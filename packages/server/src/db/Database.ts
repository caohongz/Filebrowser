import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import type { IVersionRepository, VersionRecord, DataItem } from '@ppot/types';

let dbInstance: Database.Database | null = null;

/**
 * initDatabase - 初始化 SQLite 数据库
 * 创建所有必要的表和索引
 * 使用单例模式，整个应用共享同一个连接
 */
export function initDatabase(dataDir: string): Database.Database {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = path.join(dataDir, 'ppot.db');
  const db = new Database(dbPath);

  // 性能优化
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');

  // 创建所有表
  db.exec(`
    -- 设备注册信息
    CREATE TABLE IF NOT EXISTS devices (
      id            TEXT PRIMARY KEY,
      name          TEXT NOT NULL,
      platform      TEXT NOT NULL,
      user_agent    TEXT NOT NULL,
      public_key    TEXT NOT NULL,
      registered_at TEXT NOT NULL,
      last_seen_at  TEXT NOT NULL,
      is_online     INTEGER NOT NULL DEFAULT 0
    );

    -- 数据项（核心存储表）
    CREATE TABLE IF NOT EXISTS data_items (
      id            TEXT PRIMARY KEY,
      device_id     TEXT NOT NULL,
      source        TEXT NOT NULL,
      type          TEXT NOT NULL,
      content       TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      hash          TEXT NOT NULL,
      version       INTEGER NOT NULL DEFAULT 1,
      encrypted     INTEGER NOT NULL DEFAULT 0,
      created_at    TEXT NOT NULL,
      updated_at    TEXT NOT NULL,
      synced_at     TEXT,
      tags_json     TEXT NOT NULL DEFAULT '[]',
      FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_data_items_device_id  ON data_items(device_id);
    CREATE INDEX IF NOT EXISTS idx_data_items_type       ON data_items(type);
    CREATE INDEX IF NOT EXISTS idx_data_items_updated_at ON data_items(updated_at DESC);

    -- 同步任务记录
    CREATE TABLE IF NOT EXISTS sync_tasks (
      id                TEXT PRIMARY KEY,
      device_id         TEXT NOT NULL,
      status            TEXT NOT NULL,
      direction         TEXT NOT NULL,
      conflict_strategy TEXT NOT NULL,
      total_items       INTEGER NOT NULL DEFAULT 0,
      synced_items      INTEGER NOT NULL DEFAULT 0,
      failed_items      INTEGER NOT NULL DEFAULT 0,
      started_at        TEXT NOT NULL,
      completed_at      TEXT,
      error             TEXT
    );

    -- 同步冲突记录
    CREATE TABLE IF NOT EXISTS sync_conflicts (
      id                  TEXT PRIMARY KEY,
      item_id             TEXT NOT NULL,
      local_version_json  TEXT NOT NULL,
      remote_version_json TEXT NOT NULL,
      strategy            TEXT NOT NULL,
      resolved_at         TEXT,
      resolved_by         TEXT
    );

    -- 数据项版本历史（用于回滚）
    CREATE TABLE IF NOT EXISTS item_versions (
      id           TEXT NOT NULL,
      item_id      TEXT NOT NULL,
      version      INTEGER NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_at   TEXT NOT NULL,
      PRIMARY KEY (item_id, version)
    );
    CREATE INDEX IF NOT EXISTS idx_item_versions_item_id ON item_versions(item_id);
  `);

  dbInstance = db;
  console.log(`[Database] SQLite 初始化完成: ${dbPath}`);
  return db;
}

/** 获取数据库单例（需先调用 initDatabase） */
export function getDb(): Database.Database {
  if (!dbInstance) {
    throw new Error('数据库未初始化，请先调用 initDatabase()');
  }
  return dbInstance;
}

/**
 * SQLiteVersionRepository - IVersionRepository 的 SQLite 实现
 * 供 VersionManager 使用
 */
export class SQLiteVersionRepository implements IVersionRepository {
  constructor(private readonly db: Database.Database) {}

  save(itemId: string, record: VersionRecord): void {
    this.db
      .prepare(`
        INSERT OR REPLACE INTO item_versions (id, item_id, version, snapshot_json, created_at)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(
        `${itemId}-v${record.version}`,
        itemId,
        record.version,
        JSON.stringify(record.snapshot),
        record.createdAt,
      );
  }

  findByItemId(itemId: string, limit = 20): VersionRecord[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM item_versions WHERE item_id = ? ORDER BY version DESC LIMIT ?',
      )
      .all(itemId, limit) as Array<{
      version: number;
      snapshot_json: string;
      created_at: string;
    }>;

    return rows.map((row) => ({
      version: row.version,
      snapshot: JSON.parse(row.snapshot_json) as DataItem,
      createdAt: row.created_at,
    }));
  }
}
