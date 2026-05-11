import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { DataItem, SourceReadOptions } from '@ppot/types';
import { DataItemType } from '@ppot/types';
import { BaseSourceAdapter } from '../base/SourceAdapter';

/**
 * FileSourceAdapter - 文件系统数据源适配器
 *
 * 功能：
 * - 扫描指定目录，将文件列表转换为 DataItem
 * - 支持增量读取（since 参数）
 * - 支持文件变化监听（watch 方法）
 * - 文件内容读取，适合文本/配置文件同步场景
 */
export class FileSourceAdapter extends BaseSourceAdapter {
  readonly name = 'file-source';
  readonly sourceType = 'file';

  private readonly deviceId: string;
  private watchHandler: (() => void) | null = null;

  constructor(
    private readonly watchDir: string,
    deviceId: string,
  ) {
    super();
    this.deviceId = deviceId;
  }

  async isAvailable(): Promise<boolean> {
    try {
      return fs.existsSync(this.watchDir) && fs.statSync(this.watchDir).isDirectory();
    } catch {
      return false;
    }
  }

  async read(options?: SourceReadOptions): Promise<DataItem[]> {
    if (!(await this.isAvailable())) {
      return [];
    }

    const files = this.scanDirectory(this.watchDir);
    const sinceTime = options?.since ? new Date(options.since).getTime() : 0;

    const items: DataItem[] = [];
    for (const filePath of files) {
      try {
        const stat = fs.statSync(filePath);
        const mtime = stat.mtime.getTime();

        // 增量读取：只返回 since 时间之后修改的文件
        if (mtime <= sinceTime) continue;

        const content = fs.readFileSync(filePath, 'utf8');
        const now = new Date().toISOString();
        const modifiedAt = stat.mtime.toISOString();
        const relativePath = path.relative(this.watchDir, filePath);

        const item: DataItem = {
          id: this.generateFileId(filePath),
          deviceId: this.deviceId,
          source: this.sourceType,
          type: DataItemType.FILE,
          content,
          metadata: {
            path: relativePath,
            absolutePath: filePath,
            size: stat.size,
            mimeType: this.guessMimeType(filePath),
          },
          hash: crypto.createHash('sha256').update(content).digest('hex'),
          version: 1,
          encrypted: false,
          createdAt: stat.birthtime.toISOString(),
          updatedAt: modifiedAt,
          tags: [this.getFileExtension(filePath)].filter(Boolean),
        };

        items.push(item);

        if (options?.limit && items.length >= options.limit) break;
      } catch {
        // 跳过无法读取的文件（权限问题等）
      }
    }

    return items;
  }

  /**
   * 监听目录文件变化
   * 使用 Node.js 原生 fs.watch（跨平台兼容）
   * 返回取消监听的函数
   */
  watch(callback: (items: DataItem[]) => void): () => void {
    if (this.watchHandler) {
      this.watchHandler();
    }

    let debounceTimer: NodeJS.Timeout;

    const watcher = fs.watch(
      this.watchDir,
      { recursive: true, persistent: false },
      (_eventType, filename) => {
        if (!filename) return;
        // 防抖：300ms 内的多次变化合并为一次回调
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(async () => {
          const items = await this.read();
          callback(items);
        }, 300);
      },
    );

    this.watchHandler = () => {
      watcher.close();
      clearTimeout(debounceTimer);
    };

    return this.watchHandler;
  }

  /** 递归扫描目录，返回所有文件路径 */
  private scanDirectory(dir: string): string[] {
    const files: string[] = [];
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          files.push(...this.scanDirectory(fullPath));
        } else if (entry.isFile()) {
          files.push(fullPath);
        }
      }
    } catch {
      // 忽略无权访问的目录
    }
    return files;
  }

  /** 基于文件路径生成确定性 UUID（相同路径总是生成相同 ID） */
  private generateFileId(filePath: string): string {
    const hash = crypto.createHash('md5').update(filePath).digest('hex');
    // 格式化为 UUID v4 格式（仅用于 ID 生成，非标准 UUID）
    return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`;
  }

  private guessMimeType(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.txt': 'text/plain',
      '.md': 'text/markdown',
      '.json': 'application/json',
      '.yaml': 'application/yaml',
      '.yml': 'application/yaml',
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.ts': 'application/typescript',
    };
    return mimeMap[ext] || 'application/octet-stream';
  }

  private getFileExtension(filePath: string): string {
    return path.extname(filePath).replace('.', '').toLowerCase();
  }
}
