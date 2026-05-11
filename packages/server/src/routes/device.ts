import type { FastifyInstance } from 'fastify';
import crypto from 'crypto';
import { deviceManager } from '@ppot/core';
import { getDb } from '../db/Database';
import { authMiddleware } from '../middleware/auth';
import type { Device } from '@ppot/types';

interface DbDeviceRow {
  id: string;
  name: string;
  platform: string;
  user_agent: string;
  public_key: string;
  registered_at: string;
  last_seen_at: string;
  is_online: number;
}

function rowToDevice(row: DbDeviceRow): Device {
  return {
    id: row.id,
    name: row.name,
    platform: row.platform,
    userAgent: row.user_agent,
    publicKey: row.public_key,
    registeredAt: row.registered_at,
    lastSeenAt: row.last_seen_at,
    isOnline: row.is_online === 1,
  };
}

/**
 * deviceRoutes - 设备管理路由
 *
 * POST   /api/devices/register      - 注册新设备
 * GET    /api/devices               - 获取所有设备列表
 * GET    /api/devices/:id           - 获取单个设备详情
 * PATCH  /api/devices/:id/heartbeat - 设备心跳更新
 */
export async function deviceRoutes(fastify: FastifyInstance): Promise<void> {
  const db = getDb();

  // 注册新设备
  fastify.post('/api/devices/register', async (request, reply) => {
    const body = request.body as {
      name: string;
      platform: string;
      userAgent: string;
      publicKey: string;
    };

    if (!body.name || !body.platform || !body.userAgent || !body.publicKey) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: '缺少必要字段: name, platform, userAgent, publicKey' },
      });
    }

    const device = deviceManager.createDevice({
      name: body.name,
      platform: body.platform,
      userAgent: body.userAgent,
      publicKey: body.publicKey,
    });

    db.prepare(`
      INSERT INTO devices (id, name, platform, user_agent, public_key, registered_at, last_seen_at, is_online)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      device.id,
      device.name,
      device.platform,
      device.userAgent,
      device.publicKey,
      device.registeredAt,
      device.lastSeenAt,
    );

    return reply.status(201).send({ success: true, data: device });
  });

  // 获取所有设备
  fastify.get(
    '/api/devices',
    { preHandler: authMiddleware },
    async (_request, reply) => {
      const rows = db.prepare('SELECT * FROM devices ORDER BY registered_at DESC').all() as DbDeviceRow[];
      return reply.send({ success: true, data: rows.map(rowToDevice) });
    },
  );

  // 获取单个设备
  fastify.get<{ Params: { id: string } }>(
    '/api/devices/:id',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const row = db.prepare('SELECT * FROM devices WHERE id = ?').get(request.params.id) as DbDeviceRow | undefined;
      if (!row) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: '设备不存在' },
        });
      }
      return reply.send({ success: true, data: rowToDevice(row) });
    },
  );

  // 设备心跳
  fastify.patch<{ Params: { id: string } }>(
    '/api/devices/:id/heartbeat',
    { preHandler: authMiddleware },
    async (request, reply) => {
      const now = new Date().toISOString();
      const result = db
        .prepare('UPDATE devices SET last_seen_at = ?, is_online = 1 WHERE id = ?')
        .run(now, request.params.id);

      if (result.changes === 0) {
        return reply.status(404).send({
          success: false,
          error: { code: 'NOT_FOUND', message: '设备不存在' },
        });
      }

      return reply.send({ success: true, data: { lastSeenAt: now } });
    },
  );
}
