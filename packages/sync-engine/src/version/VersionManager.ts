import type { DataItem, IVersionRepository, VersionRecord } from '@ppot/types';

/**
 * VersionManager - 数据版本历史管理
 *
 * 设计思路：
 * - 每次数据项更新前保存快照，支持版本回滚
 * - 通过 IVersionRepository 接口解耦存储实现（服务端使用 SQLite）
 * - 版本号与 DataItem.version 保持一致
 * - 提供 rollback 方法，可将数据恢复到任意历史版本
 */
export class VersionManager {
  constructor(private readonly repo: IVersionRepository) {}

  /**
   * 在数据项更新前保存当前版本快照
   * 调用方应在每次 storage.put() 前调用此方法
   */
  saveSnapshot(item: DataItem): void {
    const record: VersionRecord = {
      version: item.version,
      snapshot: { ...item }, // 深拷贝防止引用污染
      createdAt: new Date().toISOString(),
    };
    this.repo.save(item.id, record);
  }

  /**
   * 获取数据项的版本历史列表（按版本号降序）
   * @param itemId - 数据项 UUID
   * @param limit - 最多返回条数，默认 20
   */
  getHistory(itemId: string, limit = 20): VersionRecord[] {
    return this.repo
      .findByItemId(itemId, limit)
      .sort((a, b) => b.version - a.version);
  }

  /**
   * 回滚到指定版本
   * @param itemId - 数据项 UUID
   * @param version - 目标版本号
   * @returns 指定版本的 DataItem 快照，若不存在则返回 null
   */
  rollback(itemId: string, version: number): DataItem | null {
    const records = this.repo.findByItemId(itemId);
    const record = records.find((r) => r.version === version);
    if (!record) return null;
    return { ...record.snapshot };
  }

  /**
   * 获取数据项的最新版本号
   */
  getLatestVersion(itemId: string): number {
    const records = this.repo.findByItemId(itemId, 1);
    if (records.length === 0) return 0;
    return Math.max(...records.map((r) => r.version));
  }
}
