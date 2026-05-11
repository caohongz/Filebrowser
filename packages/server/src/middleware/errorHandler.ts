import type { FastifyError, FastifyRequest, FastifyReply } from 'fastify';

/**
 * errorHandler - 全局错误处理中间件
 * 统一包装所有未捕获的错误为标准 ApiResponse 格式
 */
export function errorHandler(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  const statusCode = error.statusCode || 500;
  const code = statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR';

  // 生产环境不暴露内部错误详情
  const message =
    statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? '服务器内部错误'
      : error.message;

  console.error(`[Error] ${request.method} ${request.url}:`, error);

  reply.status(statusCode).send({
    success: false,
    error: { code, message },
  });
}
