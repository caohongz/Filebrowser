import Database from 'better-sqlite3';
import type { DataItem, DataItemFilter } from '@ppot/types';
import { StorageType } from '@ppot/types';
import { BaseStorageAdapter } from '../base/StorageAdapter';

/**
 * SQLiteStorageAdapter - SQLite 数据库存储适配器
 *
 * 设计思路：
 * - 使用 better-sqlite3 同步 API，简化错误处理，适合轻量场景
 * - 所有 async 方法内部使用同步操作，立即 resolve
 * - 支持完整的 DataItemFilter 查询，避免全表扫描
 * - metadata 和 tags 以 JSON 字符串存储，保持 schema 灵活性
 */
export class SQLiteStorageAdapter extends BaseStorageAdapter {
  readonly name = 'sqlite';
  readonly type = StorageType.SQLITE;

  private db!: Database.Database;

  constructor(private readonly dbPath: string) {
    super();
  }

  async init(): Promise<void> {
    this.db = new Database(this.dbPath);
    // 开启 WAL 模式提升并发读性能
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.createTable();
  }

  private createTable(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS data_items (
        id          TEXT PRIMARY KEY,
        device_id   TEXT NOT NULL,
        source      TEXT NOT NULL,
        type        TEXT NOT NULL,
        content     TEXT NOT NULL,
        metadata_json TEXT NOT NULL DEFAULT '{}',
        hash        TEXT NOT NULL,
        version     INTEGER NOT NULL DEFAULT 1,
        encrypted   INTEGER NOT NULL DEFAULT 0,
        created_at  TEXT NOT NULL,
        updated_at  TEXT NOT NULL,
        synced_at   TEXT,
        tags_json   TEXT NOT NULL DEFAULT '[]'
      );
      CREATE INDEX IF NOT EXISTS idx_data_items_device_id ON data_items(device_id);
      CREATE INDEX IF NOT EXISTS idx_data_items_type ON data_items(type);
      CREATE INDEX IF NOT EXISTS idx_data_items_updated_at ON data_items(updated_at);
    `);
  }

  async get(id: string): Promise<DataItem | null> {
    const row = this.db
      .prepare('SELECT * FROM data_items WHERE id = ?')
      .get(id) as DbRow | undefined;

    return row ? this.rowToItem(row) : null;
  }

  async put(item: DataItem): Promise<void> {
    this.db
      .prepare(`
        INSERT INTO data_items
          (id, device_id, source, type, content, metadata_json, hash, version,
           encrypted, created_at, updated_at, synced_at, tags_json)
        VALUES
          (@id, @deviceId, @source, @type, @content, @metadataJson, @hash, @version,
           @encrypted, @createdAt, @updatedAt, @syncedAt, @tagsJson)
        ON CONFLICT(id) DO UPDATE SET
          content      = excluded.content,
          metadata_json = excluded.metadata_json,
          hash         = excluded.hash,
          version      = excluded.version,
          encrypted    = excluded.encrypted,
          updated_at   = excluded.updated_at,
          synced_at    = excluded.synced_at,
          tags_json    = excluded.tags_json
      `)
      .run({
        id: item.id,
        deviceId: item.deviceId,
        source: item.source,
        type: item.type,
        content: item.content,
        metadataJson: JSON.stringify(item.metadata),
        hash: item.hash,
        version: item.version,
        encrypted: item.encrypted ? 1 : 0,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        syncedAt: item.syncedAt ?? null,
        tagsJson: JSON.stringify(item.tags),
      });
  }

  async putMany(items: DataItem[]): Promise<void> {
    // 使用事务批量写入，性能显著优于逐条插入
    const insertMany = this.db.transaction((rows: DataItem[]) => {
      for (const item of rows) {
        this.db
          .prepare(`
            INSERT INTO data_items
              (id, device_id, source, type, content, metadata_json, hash, version,
               encrypted, created_at, updated_at, synced_at, tags_json)
            VALUES
              (@id, @deviceId, @source, @type, @content, @metadataJson, @hash, @version,
               @encrypted, @createdAt, @updatedAt, @syncedAt, @tagsJson)
            ON CONFLICT(id) DO UPDATE SET
              content      = excluded.content,
              metadata_json = excluded.metadata_json,
              hash         = excluded.hash,
              version      = excluded.version,
              encrypted    = excluded.encrypted,
              updated_at   = excluded.updated_at,
              synced_at    = excluded.synced_at,
              tags_json    = excluded.tags_json
          `)
          .run({
            id: item.id,
            deviceId: item.deviceId,
            source: item.source,
            type: item.type,
            content: item.content,
            metadataJson: JSON.stringify(item.metadata),
            hash: item.hash,
            version: item.version,
            encrypted: item.encrypted ? 1 : 0,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
            syncedAt: item.syncedAt ?? null,
            tagsJson: JSON.stringify(item.tags),
          });
      }
    });
    insertMany(items);
  }

  async delete(id: string): Promise<void> {
    this.db.prepare('DELETE FROM data_items WHERE id = ?').run(id);
  }

  async exists(id: string): Promise<boolean> {
    const row = this.db
      .prepare('SELECT 1 FROM data_items WHERE id = ?')
      .get(id);
    return row !== undefined;
  }

  async list(filter?: DataItemFilter): Promise<DataItem[]> {
    const { sql, params } = this.buildQuery(filter);
    const rows = this.db.prepare(sql).all(...params) as DbRow[];
    return rows.map((row) => this.rowToItem(row));
  }

  async count(filter?: DataItemFilter): Promise<number> {
    const { sql, params } = this.buildQuery(filter, true);
    const result = this.db.prepare(sql).get(...params) as { count: number };
    return result.count;
  }

  async destroy(): Promise<void> {
    this.db.close();
  }

  /** 构建带过滤条件的 SQL 查询 */
  private buildQuery(
    filter?: DataItemFilter,
    countOnly = false,
  ): { sql: string; params: unknown[] } {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filter?.deviceId) {
      conditions.push('device_id = ?');
      params.push(filter.deviceId);
    }
    if (filter?.source) {
      conditions.push('source = ?');
      params.push(filter.source);
    }
    if (filter?.type) {
      conditions.push('type = ?');
      params.push(filter.type);
    }
    if (filter?.since) {
      conditions.push('updated_at > ?');
      params.push(filter.since);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderBy = 'ORDER BY updated_at DESC';

    if (countOnly) {
      return { sql: `SELECT COUNT(*) as count FROM data_items ${where}`, params };
    }

    let sql = `SELECT * FROM data_items ${where} ${orderBy}`;

    if (filter?.limit) {
      sql += ' LIMIT ?';
      params.push(filter.limit);
    }
    if (filter?.offset) {
      sql += ' OFFSET ?';
      params.push(filter.offset);
    }

    return { sql, params };
  }

  /** 将数据库行转换为 DataItem 对象 */
  private rowToItem(row: DbRow): DataItem {
    return {
      id: row.id,
      deviceId: row.device_id,
      source: row.source,
      type: row.type as DataItem['type'],
      content: row.content,
      metadata: JSON.parse(row.metadata_json || '{}'),
      hash: row.hash,
      version: row.version,
      encrypted: row.encrypted === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      syncedAt: row.synced_at ?? undefined,
      tags: JSON.parse(row.tags_json || '[]'),
    };
  }
}

/** 数据库行类型 */
interface DbRow {
  id: string;
  device_id: string;
  source: string;
  type: string;
  content: string;
  metadata_json: string;
  hash: string;
  version: number;
  encrypted: number;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
  tags_json: string;
}
