import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { DataItem, DataItemFilter } from '@ppot/types';
import { StorageType } from '@ppot/types';
import { BaseStorageAdapter } from '../base/StorageAdapter';

/** AES-256-GCM 加密结果 */
interface EncryptedData {
  iv: string;       // 初始化向量（hex）
  authTag: string;  // 认证标签（hex），用于完整性验证
  data: string;     // 加密后的数据（hex）
}

/**
 * LocalStorageAdapter - 本地加密文件存储适配器
 *
 * 设计思路：
 * - 每个 DataItem 存储为独立的 JSON 文件，文件名为 {id}.json
 * - 支持 AES-256-GCM 加密，每次写入生成随机 IV，保证密文不可预测
 * - AES-GCM 提供认证加密（AEAD），同时保证机密性和完整性
 * - 加密密钥通过构造函数注入，支持多密钥场景
 */
export class LocalStorageAdapter extends BaseStorageAdapter {
  readonly name = 'local-file';
  readonly type = StorageType.LOCAL_FILE;

  constructor(
    private readonly dataDir: string,
    private readonly encryptionKey?: string,
  ) {
    super();
  }

  async init(): Promise<void> {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
  }

  async get(id: string): Promise<DataItem | null> {
    const filePath = this.getFilePath(id);
    if (!fs.existsSync(filePath)) return null;

    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const stored = JSON.parse(raw);

      // 如果文件内容是加密的，需要解密 content 字段
      if (stored.encrypted && stored._encryptedContent && this.encryptionKey) {
        stored.content = LocalStorageAdapter.decryptContent(
          stored._encryptedContent,
          this.encryptionKey,
        );
        delete stored._encryptedContent;
      }

      return stored as DataItem;
    } catch {
      return null;
    }
  }

  async put(item: DataItem): Promise<void> {
    const filePath = this.getFilePath(item.id);
    let stored: Record<string, unknown> = { ...item };

    // 如果开启加密且有密钥，加密 content 字段
    if (item.encrypted && this.encryptionKey) {
      stored._encryptedContent = LocalStorageAdapter.encryptContent(
        item.content,
        this.encryptionKey,
      );
      stored.content = '[ENCRYPTED]'; // 明文占位，不存储实际内容
    }

    fs.writeFileSync(filePath, JSON.stringify(stored, null, 2), 'utf8');
  }

  async delete(id: string): Promise<void> {
    const filePath = this.getFilePath(id);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }

  async list(filter?: DataItemFilter): Promise<DataItem[]> {
    if (!fs.existsSync(this.dataDir)) return [];

    const files = fs.readdirSync(this.dataDir).filter((f) => f.endsWith('.json'));
    const items: DataItem[] = [];

    for (const file of files) {
      const id = path.basename(file, '.json');
      const item = await this.get(id);
      if (item) items.push(item);
    }

    return this.applyFilter(items, filter);
  }

  async destroy(): Promise<void> {
    // 本地文件存储不需要关闭连接
  }

  private getFilePath(id: string): string {
    // 安全检查：防止路径遍历攻击
    const safeId = id.replace(/[^a-zA-Z0-9-_]/g, '');
    return path.join(this.dataDir, `${safeId}.json`);
  }

  /**
   * AES-256-GCM 加密
   * 每次调用生成随机 12 字节 IV，保证相同内容产生不同密文
   * @param data - 待加密的字符串
   * @param key - 32 字节 hex 编码密钥（64 个十六进制字符）
   */
  static encryptContent(data: string, key: string): string {
    const keyBuffer = Buffer.from(key.length === 64 ? key : key.padEnd(64, '0'), 'hex');
    const iv = crypto.randomBytes(12); // GCM 推荐 12 字节 IV
    const cipher = crypto.createCipheriv('aes-256-gcm', keyBuffer, iv);

    const encrypted = Buffer.concat([
      cipher.update(data, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    const result: EncryptedData = {
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      data: encrypted.toString('hex'),
    };

    return JSON.stringify(result);
  }

  /**
   * AES-256-GCM 解密
   * authTag 验证确保数据未被篡改
   */
  static decryptContent(encryptedStr: string, key: string): string {
    const { iv, authTag, data }: EncryptedData = JSON.parse(encryptedStr);
    const keyBuffer = Buffer.from(key.length === 64 ? key : key.padEnd(64, '0'), 'hex');

    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      keyBuffer,
      Buffer.from(iv, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(authTag, 'hex'));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(data, 'hex')),
      decipher.final(),
    ]);

    return decrypted.toString('utf8');
  }
}
