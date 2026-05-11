import crypto from 'crypto';
import type { DataItem, SourceReadOptions } from '@ppot/types';
import { DataItemType } from '@ppot/types';
import { BaseSourceAdapter } from '../base/SourceAdapter';

/**
 * ClipboardSourceAdapter - 剪贴板数据源适配器
 *
 * 功能：
 * - 读取系统剪贴板内容，转换为 DataItem（类型: TEXT）
 * - 支持轮询监听剪贴板变化（watch 方法）
 * - 通过 hash 比较避免重复读取相同内容
 *
 * 注意：剪贴板访问在不同平台有不同限制，
 * 建议在有 GUI 的桌面环境中使用
 */
export class ClipboardSourceAdapter extends BaseSourceAdapter {
  readonly name = 'clipboard-source';
  readonly sourceType = 'clipboard';

  private lastHash = '';
  private pollTimer: NodeJS.Timeout | null = null;

  constructor(private readonly deviceId: string) {
    super();
  }

  async isAvailable(): Promise<boolean> {
    try {
      // 尝试 require clipboardy 来检测可用性
      require('clipboardy');
      return true;
    } catch {
      return false;
    }
  }

  async read(_options?: SourceReadOptions): Promise<DataItem[]> {
    try {
      // 动态 require 避免在无法访问剪贴板的环境中崩溃
      const clipboardy = require('clipboardy');
      const content: string = await clipboardy.read();

      if (!content || content.trim() === '') return [];

      const now = new Date().toISOString();
      const hash = crypto.createHash('sha256').update(content).digest('hex');

      const item: DataItem = {
        id: `clipboard-${hash.substring(0, 16)}`,
        deviceId: this.deviceId,
        source: this.sourceType,
        type: DataItemType.TEXT,
        content,
        metadata: {
          length: content.length,
          capturedAt: now,
        },
        hash,
        version: 1,
        encrypted: false,
        createdAt: now,
        updatedAt: now,
        tags: ['clipboard'],
      };

      return [item];
    } catch {
      // 剪贴板无法访问（无头环境、权限问题等）
      return [];
    }
  }

  /**
   * 轮询监听剪贴板变化
   * 每 2 秒检查一次，仅当内容 hash 变化时触发回调
   * 返回取消监听的函数
   */
  watch(callback: (items: DataItem[]) => void): () => void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
    }

    this.pollTimer = setInterval(async () => {
      const items = await this.read();
      if (items.length > 0 && items[0].hash !== this.lastHash) {
        this.lastHash = items[0].hash;
        callback(items);
      }
    }, 2000);

    return () => {
      if (this.pollTimer) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
      }
    };
  }
}
