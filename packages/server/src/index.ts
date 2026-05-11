/**
 * PPOT Server - 服务器入口
 *
 * 技术栈：Fastify + better-sqlite3 + ws
 * 启动方式：
 *   开发：ts-node src/index.ts
 *   生产：node dist/index.js
 */

import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocketPlugin from '@fastify/websocket';
import path from 'path';
import { initDatabase } from './db/Database';
import { deviceRoutes } from './routes/device';
import { authRoutes } from './routes/auth';
import { dataRoutes } from './routes/data';
import { syncRoutes } from './routes/sync';
import { errorHandler } from './middleware/errorHandler';
import { handleWebSocketConnection } from './ws/SyncWebSocket';

const PORT = parseInt(process.env.PORT || '3000', 10);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '../data');
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

async function bootstrap() {
  // 初始化数据库
  initDatabase(DATA_DIR);

  // 创建 Fastify 实例
  const fastify = Fastify({
    logger: {
      level: process.env.NODE_ENV === 'production' ? 'warn' : 'info',
      transport:
        process.env.NODE_ENV !== 'production'
          ? { target: 'pino-pretty', options: { colorize: true } }
          : undefined,
    },
  });

  // 注册 CORS
  await fastify.register(cors, {
    origin: [CORS_ORIGIN, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  // 注册 WebSocket 插件
  await fastify.register(websocketPlugin);

  // WebSocket 端点
  fastify.get('/ws', { websocket: true }, (socket) => {
    handleWebSocketConnection(socket as unknown as import('ws').WebSocket);
  });

  // 注册路由
  await fastify.register(deviceRoutes);
  await fastify.register(authRoutes);
  await fastify.register(dataRoutes);
  await fastify.register(syncRoutes);

  // 健康检查端点
  fastify.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '0.1.0',
  }));

  // 全局错误处理
  fastify.setErrorHandler(errorHandler);

  // 启动服务器
  try {
    await fastify.listen({ port: PORT, host: '0.0.0.0' });
    console.log(`\n🚀 PPOT Server 启动成功`);
    console.log(`   HTTP API: http://localhost:${PORT}`);
    console.log(`   WebSocket: ws://localhost:${PORT}/ws`);
    console.log(`   数据目录: ${DATA_DIR}\n`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

bootstrap();
