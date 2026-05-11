import type { WebSocket } from 'ws';
import type { WsMessage, SyncEvent } from '@ppot/types';
import { syncEngine } from '@ppot/sync-engine';

/** 已连接的 WebSocket 客户端集合（deviceId => WebSocket） */
const clients = new Map<string, WebSocket>();

/**
 * 广播消息给所有已连接客户端
 * 用于服务端主动推送同步事件
 */
export function broadcastEvent(event: SyncEvent): void {
  const message: WsMessage = {
    type: event.type,
    payload: event,
    timestamp: new Date().toISOString(),
  };
  const data = JSON.stringify(message);

  for (const [deviceId, socket] of clients.entries()) {
    if (socket.readyState === 1 /* OPEN */) {
      socket.send(data);
    } else {
      clients.delete(deviceId);
    }
  }
}

/**
 * handleWebSocketConnection - WebSocket 连接处理器
 *
 * 客户端连接后发送认证消息：
 * { type: "auth", deviceId: "<deviceId>" }
 *
 * 服务端推送同步事件给所有已认证客户端：
 * sync:start | sync:progress | sync:conflict | sync:complete | sync:error
 */
export function handleWebSocketConnection(socket: WebSocket): void {
  let deviceId: string | null = null;

  console.log('[WS] 新客户端连接');

  socket.on('message', (rawData) => {
    try {
      const message = JSON.parse(rawData.toString()) as WsMessage;

      if (message.type === 'auth') {
        const payload = message.payload as { deviceId: string };
        deviceId = payload.deviceId;
        clients.set(deviceId, socket);
        socket.send(
          JSON.stringify({
            type: 'auth:success',
            payload: { deviceId, connectedClients: clients.size },
            timestamp: new Date().toISOString(),
          }),
        );
        console.log(`[WS] 设备已认证: ${deviceId}`);
      } else if (message.type === 'ping') {
        socket.send(JSON.stringify({ type: 'pong', payload: {}, timestamp: new Date().toISOString() }));
      }
    } catch (error) {
      console.error('[WS] 消息解析失败:', error);
    }
  });

  socket.on('close', () => {
    if (deviceId) {
      clients.delete(deviceId);
      console.log(`[WS] 设备断开: ${deviceId}`);
    }
  });

  socket.on('error', (error) => {
    console.error('[WS] Socket 错误:', error);
    if (deviceId) clients.delete(deviceId);
  });

  // 发送欢迎消息
  socket.send(
    JSON.stringify({
      type: 'connected',
      payload: { message: '请发送 auth 消息完成认证' },
      timestamp: new Date().toISOString(),
    }),
  );
}

// 将同步引擎事件桥接到 WebSocket 广播
syncEngine.on('sync:start',    (event: SyncEvent) => broadcastEvent(event));
syncEngine.on('sync:progress', (event: SyncEvent) => broadcastEvent(event));
syncEngine.on('sync:conflict', (event: SyncEvent) => broadcastEvent(event));
syncEngine.on('sync:complete', (event: SyncEvent) => broadcastEvent(event));
syncEngine.on('sync:error',    (event: SyncEvent) => broadcastEvent(event));
