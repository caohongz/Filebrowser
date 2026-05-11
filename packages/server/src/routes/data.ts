import type { FastifyInstance, FastifyRequest } from 'fastify';
import crypto from 'crypto';
import type { DataItem, DataItemFilter } from '@ppot/types';
import { getDb, SQLiteVersionRepository } from '../db/Database';
import { VersionManager } from '@ppot/sync-engine';
import { authMiddleware } from '../middleware/auth';

type AuthRequest = FastifyRequest & { deviceId: string };

interface DbItemRow {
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

function rowToItem(row: DbItemRow): DataItem {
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

/**
 * dataRoutes - 数据项 CRUD 路由
 *
 * GET    /api/data          - 列表查询（支持 filter 参数）
 * GET    /api/data/:id      - 获取单个
 * POST   /api/data          - 创建
 * PUT    /api/data/:id      - 更新
 * DELETE /api/data/:id      - 删除
 * GET    /api/data/:id/versions - 获取版本历史
 */
export async function dataRoutes(fastify: FastifyInstance): Promise<void> {
  const db = getDb();
  const versionRepo = new SQLiteVersionRepository(db);
  const versionManager = new VersionManager(versionRepo);

  // 数据列表查询
  fastify.get(
    '/api/data',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const query = request.query as Record<string, string>;
      const filter: DataItemFilter = {
        deviceId: query.deviceId,
        source: query.source,
        type: query.type as DataItem['type'],
        since: query.since,
        limit: query.limit ? parseInt(query.limit) : 50,
        offset: query.offset ? parseInt(query.offset) : 0,
      };

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (filter.deviceId) { conditions.push('device_id = ?'); params.push(filter.deviceId); }
      if (filter.source)   { conditions.push('source = ?');    params.push(filter.source);   }
      if (filter.type)     { conditions.push('type = ?');       params.push(filter.type);     }
      if (filter.since)    { conditions.push('updated_at > ?'); params.push(filter.since);    }

      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = db.prepare(
        `SELECT * FROM data_items ${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`
      ).all(...params, filter.limit, filter.offset) as DbItemRow[];

      const countResult = db.prepare(
        `SELECT COUNT(*) as total FROM data_items ${where}`
      ).get(...params) as { total: number };

      return reply.send({
        success: true,
        data: rows.map(rowToItem),
        meta: { total: countResult.total, page: Math.floor((filter.offset || 0) / (filter.limit || 50)) + 1, pageSize: filter.limit },
      });
    },
  );

  // 获取单个数据项
  fastify.get<{ Params: { id: string } }>(
    '/api/data/:id',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const row = db.prepare('SELECT * FROM data_items WHERE id = ?').get(request.params.id) as DbItemRow | undefined;
      if (!row) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: '数据项不存在' } });
      }
      return reply.send({ success: true, data: rowToItem(row) });
    },
  );

  // 创建数据项
  fastify.post(
    '/api/data',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const authReq = request as AuthRequest;
      const body = request.body as Partial<DataItem>;
      const now = new Date().toISOString();

      if (!body.content || !body.type || !body.source) {
        return reply.status(400).send({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: '缺少必要字段: content, type, source' },
        });
      }

      const item: DataItem = {
        id: crypto.randomUUID(),
        deviceId: body.deviceId || authReq.deviceId,
        source: body.source,
        type: body.type,
        content: body.content,
        metadata: body.metadata || {},
        hash: crypto.createHash('sha256').update(body.content).digest('hex'),
        version: 1,
        encrypted: body.encrypted || false,
        createdAt: now,
        updatedAt: now,
        tags: body.tags || [],
      };

      db.prepare(`
        INSERT INTO data_items (id, device_id, source, type, content, metadata_json, hash, version, encrypted, created_at, updated_at, synced_at, tags_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
      `).run(
        item.id, item.deviceId, item.source, item.type, item.content,
        JSON.stringify(item.metadata), item.hash, item.version,
        item.encrypted ? 1 : 0, item.createdAt, item.updatedAt,
        JSON.stringify(item.tags),
      );

      // 保存初始版本快照
      versionManager.saveSnapshot(item);

      return reply.status(201).send({ success: true, data: item });
    },
  );

  // 更新数据项
  fastify.put<{ Params: { id: string } }>(
    '/api/data/:id',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const existing = db.prepare('SELECT * FROM data_items WHERE id = ?').get(request.params.id) as DbItemRow | undefined;
      if (!existing) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: '数据项不存在' } });
      }

      const oldItem = rowToItem(existing);
      // 更新前保存当前版本快照
      versionManager.saveSnapshot(oldItem);

      const body = request.body as Partial<DataItem>;
      const now = new Date().toISOString();
      const newContent = body.content ?? oldItem.content;

      const updated: DataItem = {
        ...oldItem,
        content: newContent,
        metadata: body.metadata ?? oldItem.metadata,
        hash: crypto.createHash('sha256').update(newContent).digest('hex'),
        version: oldItem.version + 1,
        encrypted: body.encrypted ?? oldItem.encrypted,
        updatedAt: now,
        tags: body.tags ?? oldItem.tags,
      };

      db.prepare(`
        UPDATE data_items SET content = ?, metadata_json = ?, hash = ?, version = ?, encrypted = ?, updated_at = ?, tags_json = ?
        WHERE id = ?
      `).run(
        updated.content, JSON.stringify(updated.metadata), updated.hash,
        updated.version, updated.encrypted ? 1 : 0, updated.updatedAt,
        JSON.stringify(updated.tags), updated.id,
      );

      return reply.send({ success: true, data: updated });
    },
  );

  // 删除数据项
  fastify.delete<{ Params: { id: string } }>(
    '/api/data/:id',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const result = db.prepare('DELETE FROM data_items WHERE id = ?').run(request.params.id);
      if (result.changes === 0) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: '数据项不存在' } });
      }
      return reply.send({ success: true, data: { deleted: true } });
    },
  );

  // 获取版本历史
  fastify.get<{ Params: { id: string } }>(
    '/api/data/:id/versions',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const query = request.query as { limit?: string };
      const limit = query.limit ? parseInt(query.limit) : 20;
      const history = versionManager.getHistory(request.params.id, limit);
      return reply.send({ success: true, data: history });
    },
  );
}
