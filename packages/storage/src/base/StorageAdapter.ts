import type { IStorageAdapter, DataItem, DataItemFilter } from '@ppot/types';

/**
 * BaseStorageAdapter - 存储适配器抽象基类
 *
 * 提供通用的过滤逻辑，子类只需实现底层存储操作
 * 所有子类通过此基类享受统一的 filter 处理能力
 */
export abstract class BaseStorageAdapter implements IStorageAdapter {
  abstract readonly name: string;
  abstract readonly type: import('@ppot/types').StorageType;
  abstract init(): Promise<void>;
  abstract get(id: string): Promise<DataItem | null>;
  abstract put(item: DataItem): Promise<void>;
  abstract delete(id: string): Promise<void>;
  abstract destroy(): Promise<void>;

  /**
   * getMany 默认实现：并发调用 get()
   * 高性能场景下子类可覆盖此方法使用批量查询
   */
  async getMany(ids: string[]): Promise<DataItem[]> {
    const results = await Promise.all(ids.map((id) => this.get(id)));
    return results.filter((item): item is DataItem => item !== null);
  }

  /**
   * list 默认实现：调用 listAll() 再应用过滤器
   * 子类通常应覆盖此方法以使用更高效的查询
   */
  async list(filter?: DataItemFilter): Promise<DataItem[]> {
    const all = await this.listAll();
    return this.applyFilter(all, filter);
  }

  /**
   * putMany 默认实现：串行调用 put()
   * 支持事务的存储后端应覆盖此方法
   */
  async putMany(items: DataItem[]): Promise<void> {
    for (const item of items) {
      await this.put(item);
    }
  }

  async exists(id: string): Promise<boolean> {
    const item = await this.get(id);
    return item !== null;
  }

  async count(filter?: DataItemFilter): Promise<number> {
    const items = await this.list(filter);
    return items.length;
  }

  /**
   * 子类实现此方法返回所有数据（无过滤）
   * 当 list() 没有被覆盖时使用
   */
  protected async listAll(): Promise<DataItem[]> {
    throw new Error('listAll() 方法未实现，请覆盖 list() 方法');
  }

  /**
   * 通用过滤器逻辑
   * 应用 DataItemFilter 中的各种条件
   */
  protected applyFilter(items: DataItem[], filter?: DataItemFilter): DataItem[] {
    if (!filter) return items;

    let result = items;

    if (filter.deviceId) {
      result = result.filter((item) => item.deviceId === filter.deviceId);
    }

    if (filter.source) {
      result = result.filter((item) => item.source === filter.source);
    }

    if (filter.type) {
      result = result.filter((item) => item.type === filter.type);
    }

    if (filter.tags && filter.tags.length > 0) {
      result = result.filter((item) =>
        filter.tags!.some((tag) => item.tags.includes(tag)),
      );
    }

    if (filter.since) {
      const sinceTime = new Date(filter.since).getTime();
      result = result.filter(
        (item) => new Date(item.updatedAt).getTime() > sinceTime,
      );
    }

    if (filter.offset) {
      result = result.slice(filter.offset);
    }

    if (filter.limit) {
      result = result.slice(0, filter.limit);
    }

    return result;
  }
}
