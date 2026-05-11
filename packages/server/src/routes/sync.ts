import type { FastifyInstance } from 'fastify';
import crypto from 'crypto';
import type { DataItem, SyncTask, SyncConflict, ConflictStrategy } from '@ppot/types';
import { SQLiteStorageAdapter } from '@ppot/storage';
import { SyncEngine, VersionManager } from '@ppot/sync-engine';
import { getDb, SQLiteVersionRepository } from '../db/Database';
import { authMiddleware } from '../middleware/auth';

interface DbTaskRow {
  id: string;
  device_id: string;
  status: string;
  direction: string;
  conflict_strategy: string;
  total_items: number;
  synced_items: number;
  failed_items: number;
  started_at: string;
  completed_at: string | null;
  error: string | null;
}

interface DbConflictRow {
  id: string;
  item_id: string;
  local_version_json: string;
  remote_version_json: string;
  strategy: string;
  resolved_at: string | null;
  resolved_by: string | null;
}

function rowToTask(row: DbTaskRow): SyncTask {
  return {
    id: row.id,
    deviceId: row.device_id,
    status: row.status as SyncTask['status'],
    direction: row.direction as SyncTask['direction'],
    conflictStrategy: row.conflict_strategy as ConflictStrategy,
    totalItems: row.total_items,
    syncedItems: row.synced_items,
    failedItems: row.failed_items,
    startedAt: row.started_at,
    completedAt: row.completed_at ?? undefined,
    error: row.error ?? undefined,
  };
}

function rowToConflict(row: DbConflictRow): SyncConflict {
  return {
    id: row.id,
    itemId: row.item_id,
    localVersion: JSON.parse(row.local_version_json) as DataItem,
    remoteVersion: JSON.parse(row.remote_version_json) as DataItem,
    strategy: row.strategy as ConflictStrategy,
    resolvedAt: row.resolved_at ?? undefined,
    resolvedBy: row.resolved_by ?? undefined,
  };
}

/**
 * syncRoutes - 同步操作路由
 *
 * POST /api/sync/push               - 推送数据到服务器
 * POST /api/sync/pull               - 从服务器拉取数据
 * GET  /api/sync/tasks              - 同步任务列表
 * GET  /api/sync/tasks/:id          - 同步任务详情
 * GET  /api/sync/conflicts          - 待处理冲突列表
 * POST /api/sync/conflicts/:id/resolve - 解决冲突
 */
export async function syncRoutes(fastify: FastifyInstance): Promise<void> {
  const db = getDb();
  const syncEngine = new SyncEngine();
  const versionRepo = new SQLiteVersionRepository(db);
  const versionManager = new VersionManager(versionRepo);

  // 监听冲突事件，持久化到数据库
  syncEngine.on('sync:conflict', (event: { conflict: SyncConflict }) => {
    const { conflict } = event;
    db.prepare(`
      INSERT OR IGNORE INTO sync_conflicts (id, item_id, local_version_json, remote_version_json, strategy)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      conflict.id,
      conflict.itemId,
      JSON.stringify(conflict.localVersion),
      JSON.stringify(conflict.remoteVersion),
      conflict.strategy,
    );
  });

  // 获取服务器 SQLite 存储适配器
  const getStorage = () => {
    const dataDir = process.env.DATA_DIR || './data';
    const dbPath = require('path').join(dataDir, 'ppot.db');
    return new SQLiteStorageAdapter(dbPath);
  };

  // 保存同步任务到数据库
  const saveTask = (task: SyncTask) => {
    db.prepare(`
      INSERT OR REPLACE INTO sync_tasks
        (id, device_id, status, direction, conflict_strategy, total_items, synced_items, failed_items, started_at, completed_at, error)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      task.id, task.deviceId, task.status, task.direction, task.conflictStrategy,
      task.totalItems, task.syncedItems, task.failedItems,
      task.startedAt, task.completedAt ?? null, task.error ?? null,
    );
  };

  // 推送数据
  fastify.post(
    '/api/sync/push',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const body = request.body as {
        deviceId: string;
        items: DataItem[];
        conflictStrategy?: ConflictStrategy;
      };

      if (!body.deviceId || !Array.isArray(body.items)) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: '缺少 deviceId 或 items' },
        });
      }

      // 使用共享数据库（同一 SQLite 文件）
      const storage = getStorage();
      await storage.init();

      // 推送前为每个有变化的 item 保存版本快照
      for (const item of body.items) {
        const existing = await storage.get(item.id);
        if (existing && existing.hash !== item.hash) {
          versionManager.saveSnapshot(existing);
        }
      }

      const task = await syncEngine.push(
        body.deviceId,
        body.items,
        storage,
        body.conflictStrategy,
      );

      saveTask(task);
      await storage.destroy();

      return reply.send({ success: true, data: task });
    },
  );

  // 拉取数据
  fastify.post(
    '/api/sync/pull',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const body = request.body as {
        deviceId: string;
        filter?: { since?: string; type?: string; limit?: number };
      };

      const storage = getStorage();
      await storage.init();

      const items = await syncEngine.pull(
        body.deviceId || '',
        body.filter || {},
        storage,
      );

      await storage.destroy();
      return reply.send({ success: true, data: items });
    },
  );

  // 同步任务列表
  fastify.get(
    '/api/sync/tasks',
    { preHandler: authMiddleware },
    async (_request, reply) => {
      const rows = db
        .prepare('SELECT * FROM sync_tasks ORDER BY started_at DESC LIMIT 100')
        .all() as DbTaskRow[];
      return reply.send({ success: true, data: rows.map(rowToTask) });
    },
  );

  // 同步任务详情
  fastify.get<{ Params: { id: string } }>(
    '/api/sync/tasks/:id',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const row = db
        .prepare('SELECT * FROM sync_tasks WHERE id = ?')
        .get(request.params.id) as DbTaskRow | undefined;

      if (!row) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: '任务不存在' } });
      }
      return reply.send({ success: true, data: rowToTask(row) });
    },
  );

  // 冲突列表（未解决）
  fastify.get(
    '/api/sync/conflicts',
    { preHandler: authMiddleware },
    async (_request, reply) => {
      const rows = db
        .prepare('SELECT * FROM sync_conflicts WHERE resolved_at IS NULL ORDER BY rowid DESC')
        .all() as DbConflictRow[];
      return reply.send({ success: true, data: rows.map(rowToConflict) });
    },
  );

  // 解决冲突
  fastify.post<{ Params: { id: string } }>(
    '/api/sync/conflicts/:id/resolve',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const body = request.body as { winner: 'local' | 'remote'; resolvedBy: string };
      const conflictRow = db
        .prepare('SELECT * FROM sync_conflicts WHERE id = ?')
        .get(request.params.id) as DbConflictRow | undefined;

      if (!conflictRow) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: '冲突记录不存在' } });
      }

      const conflict = rowToConflict(conflictRow);
      const winner = body.winner === 'local' ? conflict.localVersion : conflict.remoteVersion;

      // 将胜出版本写入存储
      const storage = getStorage();
      await storage.init();
      await storage.put({ ...winner, syncedAt: new Date().toISOString() });
      await storage.destroy();

      // 标记冲突已解决
      const now = new Date().toISOString();
      db.prepare('UPDATE sync_conflicts SET resolved_at = ?, resolved_by = ? WHERE id = ?').run(
        now, body.resolvedBy || '', request.params.id,
      );

      return reply.send({ success: true, data: { resolvedAt: now, winner } });
    },
  );
}
