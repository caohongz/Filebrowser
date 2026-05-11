import type { FastifyInstance } from 'fastify';
import { authService } from '@ppot/core';
import { getDb } from '../db/Database';

/**
 * authRoutes - 认证路由
 *
 * POST /api/auth/login - 设备登录，返回 JWT
 */
export async function authRoutes(fastify: FastifyInstance): Promise<void> {
  const db = getDb();

  fastify.post('/api/auth/login', async (request, reply) => {
    const body = request.body as { deviceId: string };

    if (!body.deviceId) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: '缺少 deviceId 字段' },
      });
    }

    // 验证设备是否已注册
    const device = db
      .prepare('SELECT id, name FROM devices WHERE id = ?')
      .get(body.deviceId) as { id: string; name: string } | undefined;

    if (!device) {
      return reply.status(401).send({
        success: false,
        error: { code: 'DEVICE_NOT_FOUND', message: '设备未注册，请先调用 /api/devices/register' },
      });
    }

    // 签发 JWT（有效期 24h）
    const token = authService.signToken(device.id);

    // 更新设备在线状态
    db.prepare('UPDATE devices SET last_seen_at = ?, is_online = 1 WHERE id = ?').run(
      new Date().toISOString(),
      device.id,
    );

    return reply.send({
      success: true,
      data: {
        token,
        deviceId: device.id,
        deviceName: device.name,
        expiresIn: '24h',
      },
    });
  });
}
