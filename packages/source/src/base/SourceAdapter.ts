import type { ISourceAdapter, DataItem, SourceReadOptions } from '@ppot/types';

/**
 * BaseSourceAdapter - 数据源适配器抽象基类
 * 提供通用的工具方法，子类实现具体的数据读取逻辑
 */
export abstract class BaseSourceAdapter implements ISourceAdapter {
  abstract readonly name: string;
  abstract readonly sourceType: string;
  abstract isAvailable(): Promise<boolean>;
  abstract read(options?: SourceReadOptions): Promise<DataItem[]>;

  /**
   * 计算内容的 SHA-256 哈希
   * 用于快速比较数据是否发生变化
   */
  protected hashContent(content: string): string {
    const crypto = require('crypto') as typeof import('crypto');
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  /**
   * 创建基础 DataItem 结构
   * 子类调用此方法创建符合规范的数据项
   */
  protected createItem(partial: Omit<DataItem, 'hash' | 'version' | 'encrypted' | 'tags'>): DataItem {
    return {
      ...partial,
      hash: this.hashContent(partial.content),
      version: 1,
      encrypted: false,
      tags: [],
    };
  }
}
