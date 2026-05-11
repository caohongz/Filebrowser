import type { FastifyRequest, FastifyReply } from 'fastify';
import { authService } from '@ppot/core';

/**
 * authMiddleware - JWT 验证中间件
 * 作为 Fastify preHandler hook 使用
 * 验证通过后，将 deviceId 注入 request 对象
 */
export async function authMiddleware(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const token = authService.extractBearerToken(request.headers.authorization);

  if (!token) {
    return reply.status(401).send({
      success: false,
      error: { code: 'UNAUTHORIZED', message: '请提供 Authorization Bearer Token' },
    });
  }

  try {
    const payload = authService.verifyToken(token);
    // 将设备 ID 注入请求上下文，供后续处理器使用
    (request as FastifyRequest & { deviceId: string }).deviceId = payload.deviceId;
  } catch (error) {
    return reply.status(401).send({
      success: false,
      error: {
        code: 'INVALID_TOKEN',
        message: error instanceof Error ? error.message : '令牌无效或已过期',
      },
    });
  }
}
