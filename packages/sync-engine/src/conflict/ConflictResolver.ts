import crypto from 'crypto';
import type { DataItem, SyncConflict, ConflictStrategy } from '@ppot/types';

/**
 * ConflictResolver - 数据同步冲突检测与解决
 *
 * 冲突判定规则：
 * - 当本地版本和远程版本的 hash 不同，且 updatedAt 时间戳也不同时，认定为冲突
 * - 仅 hash 不同但 updatedAt 相同（极低概率），视为重复写入，取远程版本
 *
 * 解决策略：
 * - LAST_WRITE_WINS：比较 updatedAt，取时间更新的版本
 * - FIRST_WRITE_WINS：取时间更早的版本（保护原始数据）
 * - MANUAL：不自动解决，返回 localVersion（等待人工干预）
 */
export class ConflictResolver {
  /**
   * 检测两个版本是否存在冲突
   * @returns true 表示存在需要处理的冲突
   */
  detect(local: DataItem, remote: DataItem): boolean {
    // hash 相同：内容一致，无冲突
    if (local.hash === remote.hash) return false;
    // updatedAt 相同但 hash 不同：hash 碰撞或数据异常，视为无冲突取远程
    if (local.updatedAt === remote.updatedAt) return false;
    // hash 不同且时间戳不同：真实冲突
    return true;
  }

  /**
   * 创建冲突记录对象
   */
  createConflict(
    local: DataItem,
    remote: DataItem,
    strategy: ConflictStrategy,
  ): SyncConflict {
    return {
      id: crypto.randomUUID(),
      itemId: local.id,
      localVersion: local,
      remoteVersion: remote,
      strategy,
    };
  }

  /**
   * 根据策略解决冲突，返回胜出版本
   */
  resolve(conflict: SyncConflict): DataItem {
    const { localVersion, remoteVersion, strategy } = conflict;

    switch (strategy) {
      case 'last_write_wins': {
        // 比较 updatedAt，取时间戳更晚的版本
        const localTime = new Date(localVersion.updatedAt).getTime();
        const remoteTime = new Date(remoteVersion.updatedAt).getTime();
        return localTime >= remoteTime ? localVersion : remoteVersion;
      }

      case 'first_write_wins': {
        // 取时间戳更早的版本（保护原始数据不被覆盖）
        const localTime = new Date(localVersion.updatedAt).getTime();
        const remoteTime = new Date(remoteVersion.updatedAt).getTime();
        return localTime <= remoteTime ? localVersion : remoteVersion;
      }

      case 'manual':
      default:
        // 手动策略：暂时保留本地版本，等待人工解决
        return localVersion;
    }
  }

  /**
   * 批量检测冲突
   * @param localItems - 本地数据项（indexed by id）
   * @param remoteItems - 远程数据项
   */
  detectBatch(
    localItems: Map<string, DataItem>,
    remoteItems: DataItem[],
  ): Array<{ local: DataItem; remote: DataItem }> {
    const conflicts: Array<{ local: DataItem; remote: DataItem }> = [];

    for (const remote of remoteItems) {
      const local = localItems.get(remote.id);
      if (local && this.detect(local, remote)) {
        conflicts.push({ local, remote });
      }
    }

    return conflicts;
  }
}
