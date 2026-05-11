import { EventEmitter } from 'events';
import crypto from 'crypto';
import type {
  DataItem,
  SyncTask,
  SyncEvent,
  IStorageAdapter,
  DataItemFilter,
  ConflictStrategy,
} from '@ppot/types';
import { SyncStatus, SyncDirection } from '@ppot/types';
import { ConflictResolver } from '../conflict/ConflictResolver';

/**
 * SyncEngine - 事件驱动的数据同步调度引擎
 *
 * 设计思路：
 * - 继承 Node.js EventEmitter，以事件为核心驱动同步生命周期
 * - 每次同步操作创建独立的 SyncTask 记录，可查询历史
 * - push 操作使用 delta 算法：仅同步 hash 发生变化的数据项，减少传输量
 * - 支持手动触发和定时自动同步两种模式
 *
 * 事件类型: sync:start | sync:progress | sync:conflict | sync:complete | sync:error
 */
export class SyncEngine extends EventEmitter {
  private tasks: Map<string, SyncTask> = new Map();
  private autoSyncTimer: NodeJS.Timeout | null = null;
  private conflictResolver: ConflictResolver;

  constructor() {
    super();
    this.conflictResolver = new ConflictResolver();
  }

  /**
   * 推送数据到存储层（Delta 同步）
   *
   * 算法：
   * 1. 对每个 item，先检查存储中是否存在相同 ID
   * 2. 若不存在或 hash 不同，则写入（新增或更新）
   * 3. 若 hash 相同，跳过（幂等）
   * 4. 检测冲突：存在旧版本且 updatedAt 不同时，触发冲突事件
   */
  async push(
    deviceId: string,
    items: DataItem[],
    storage: IStorageAdapter,
    conflictStrategy: ConflictStrategy = 'last_write_wins' as ConflictStrategy,
  ): Promise<SyncTask> {
    const task = this.createTask(deviceId, SyncDirection.PUSH, conflictStrategy, items.length);
    this.emitEvent({ type: 'sync:start', task });

    try {
      for (const item of items) {
        try {
          const existing = await storage.get(item.id);

          if (existing) {
            // 检测冲突：双方都有修改（hash 不同 + 时间戳不同）
            const conflict = this.conflictResolver.detect(existing, item);
            if (conflict) {
              const conflictRecord = this.conflictResolver.createConflict(
                existing,
                item,
                conflictStrategy,
              );
              const resolved = this.conflictResolver.resolve(conflictRecord);

              this.emitEvent({ type: 'sync:conflict', conflict: conflictRecord });

              // 仅在非手动策略下自动写入解决结果
              if (conflictStrategy !== 'manual') {
                await storage.put({ ...resolved, syncedAt: new Date().toISOString() });
              }
            } else if (existing.hash !== item.hash) {
              // 无冲突但有变化，直接更新
              await storage.put({ ...item, syncedAt: new Date().toISOString() });
            }
            // hash 相同则跳过（幂等）
          } else {
            // 新数据项，直接写入
            await storage.put({ ...item, syncedAt: new Date().toISOString() });
          }

          task.syncedItems++;
          this.emitEvent({ type: 'sync:progress', task, item });
        } catch (itemError) {
          task.failedItems++;
          console.error(`[SyncEngine] push item ${item.id} failed:`, itemError);
        }
      }

      task.status = SyncStatus.COMPLETED;
      task.completedAt = new Date().toISOString();
    } catch (error) {
      task.status = SyncStatus.FAILED;
      task.error = error instanceof Error ? error.message : String(error);
      task.completedAt = new Date().toISOString();
      this.emitEvent({ type: 'sync:error', task, error: error as Error });
    }

    this.tasks.set(task.id, task);
    this.emitEvent({ type: 'sync:complete', task });
    return task;
  }

  /**
   * 从存储层拉取数据
   * @param filter - 过滤条件，常用 since 字段实现增量拉取
   */
  async pull(
    deviceId: string,
    filter: DataItemFilter,
    storage: IStorageAdapter,
  ): Promise<DataItem[]> {
    const task = this.createTask(deviceId, SyncDirection.PULL, 'last_write_wins' as ConflictStrategy, 0);
    this.emitEvent({ type: 'sync:start', task });

    try {
      const items = await storage.list(filter);
      task.totalItems = items.length;
      task.syncedItems = items.length;
      task.status = SyncStatus.COMPLETED;
      task.completedAt = new Date().toISOString();
      this.tasks.set(task.id, task);
      this.emitEvent({ type: 'sync:complete', task });
      return items;
    } catch (error) {
      task.status = SyncStatus.FAILED;
      task.error = error instanceof Error ? error.message : String(error);
      task.completedAt = new Date().toISOString();
      this.tasks.set(task.id, task);
      this.emitEvent({ type: 'sync:error', task, error: error as Error });
      throw error;
    }
  }

  /**
   * 双向同步（先 pull 最新状态，再 push 本地变化）
   */
  async sync(
    deviceId: string,
    localItems: DataItem[],
    storage: IStorageAdapter,
    conflictStrategy: ConflictStrategy = 'last_write_wins' as ConflictStrategy,
  ): Promise<SyncTask> {
    // 先拉取远程最新数据
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    await this.pull(deviceId, { since }, storage);

    // 再推送本地数据
    return this.push(deviceId, localItems, storage, conflictStrategy);
  }

  /**
   * 启动定时自动同步
   * @param intervalMs - 同步间隔（毫秒），默认 30 秒
   */
  startAutoSync(
    deviceId: string,
    getItems: () => Promise<DataItem[]>,
    storage: IStorageAdapter,
    intervalMs = 30000,
  ): void {
    this.stopAutoSync();
    this.autoSyncTimer = setInterval(async () => {
      try {
        const items = await getItems();
        await this.push(deviceId, items, storage);
      } catch (error) {
        console.error('[SyncEngine] 自动同步失败:', error);
      }
    }, intervalMs);
    console.log(`[SyncEngine] 自动同步已启动，间隔 ${intervalMs}ms`);
  }

  /** 停止自动同步 */
  stopAutoSync(): void {
    if (this.autoSyncTimer) {
      clearInterval(this.autoSyncTimer);
      this.autoSyncTimer = null;
      console.log('[SyncEngine] 自动同步已停止');
    }
  }

  /** 获取任务列表 */
  getTasks(): SyncTask[] {
    return Array.from(this.tasks.values()).sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
    );
  }

  /** 按 ID 获取任务 */
  getTask(taskId: string): SyncTask | undefined {
    return this.tasks.get(taskId);
  }

  /** 创建新任务对象 */
  private createTask(
    deviceId: string,
    direction: SyncDirection,
    conflictStrategy: ConflictStrategy,
    totalItems: number,
  ): SyncTask {
    return {
      id: crypto.randomUUID(),
      deviceId,
      status: SyncStatus.RUNNING,
      direction,
      conflictStrategy,
      totalItems,
      syncedItems: 0,
      failedItems: 0,
      startedAt: new Date().toISOString(),
    };
  }

  /** 类型安全的事件发射辅助方法 */
  private emitEvent(event: SyncEvent): void {
    this.emit(event.type, event);
  }
}

// 导出单例
export const syncEngine = new SyncEngine();
