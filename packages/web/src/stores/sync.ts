import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { syncApi, dataApi, type SyncTask, type SyncConflict, type DataItem } from '../api/client';
import { useDeviceStore } from './device';
import { ElMessage } from 'element-plus';

type WsStatus = 'disconnected' | 'connecting' | 'connected';

export const useSyncStore = defineStore('sync', () => {
  const tasks = ref<SyncTask[]>([]);
  const conflicts = ref<SyncConflict[]>([]);
  const wsStatus = ref<WsStatus>('disconnected');
  const wsClient = ref<WebSocket | null>(null);
  const lastSyncAt = ref<string>('');
  const syncEvents = ref<Array<{ type: string; message: string; time: string }>>([]);

  const pendingConflicts = computed(() =>
    conflicts.value.filter((c) => !c.resolvedAt),
  );
  const activeTasks = computed(() =>
    tasks.value.filter((t) => t.status === 'running'),
  );

  /** 建立 WebSocket 连接 */
  function connectWs() {
    if (wsStatus.value === 'connected') return;

    const deviceStore = useDeviceStore();
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${location.host}/ws`;

    wsStatus.value = 'connecting';
    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      wsStatus.value = 'connected';
      // 认证
      ws.send(JSON.stringify({
        type: 'auth',
        payload: { deviceId: deviceStore.currentDeviceId },
        timestamp: new Date().toISOString(),
      }));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        handleWsMessage(msg);
      } catch {
        // ignore
      }
    };

    ws.onclose = () => {
      wsStatus.value = 'disconnected';
      wsClient.value = null;
      // 5 秒后自动重连
      setTimeout(() => connectWs(), 5000);
    };

    ws.onerror = () => {
      wsStatus.value = 'disconnected';
    };

    wsClient.value = ws;
  }

  /** 断开 WebSocket */
  function disconnectWs() {
    wsClient.value?.close();
    wsClient.value = null;
    wsStatus.value = 'disconnected';
  }

  /** 处理 WebSocket 消息 */
  function handleWsMessage(msg: { type: string; payload: unknown; timestamp: string }) {
    const eventMessages: Record<string, string> = {
      'sync:start': '同步开始',
      'sync:complete': '同步完成',
      'sync:conflict': '检测到数据冲突',
      'sync:error': '同步失败',
    };

    if (eventMessages[msg.type]) {
      syncEvents.value.unshift({
        type: msg.type,
        message: eventMessages[msg.type],
        time: msg.timestamp,
      });
      // 最多保留 50 条事件记录
      if (syncEvents.value.length > 50) {
        syncEvents.value = syncEvents.value.slice(0, 50);
      }
    }

    if (msg.type === 'sync:complete') {
      lastSyncAt.value = msg.timestamp;
      fetchTasks();
    }

    if (msg.type === 'sync:conflict') {
      fetchConflicts();
      ElMessage.warning('检测到同步冲突，请到数据管理页面处理');
    }
  }

  /** 拉取任务列表 */
  async function fetchTasks() {
    try {
      const res = await syncApi.tasks();
      if (res.data.success && res.data.data) {
        tasks.value = res.data.data;
      }
    } catch {
      // ignore
    }
  }

  /** 拉取冲突列表 */
  async function fetchConflicts() {
    try {
      const res = await syncApi.conflicts();
      if (res.data.success && res.data.data) {
        conflicts.value = res.data.data;
      }
    } catch {
      // ignore
    }
  }

  /** 手动触发同步 */
  async function triggerSync(items: DataItem[]) {
    const deviceStore = useDeviceStore();
    if (!deviceStore.currentDeviceId) {
      ElMessage.error('请先注册设备');
      return;
    }

    try {
      const res = await syncApi.push(deviceStore.currentDeviceId, items);
      if (res.data.success) {
        lastSyncAt.value = new Date().toISOString();
        await fetchTasks();
        ElMessage.success('同步成功');
      }
    } catch (error) {
      ElMessage.error('同步失败，请检查服务器连接');
    }
  }

  /** 解决冲突 */
  async function resolveConflict(conflictId: string, winner: 'local' | 'remote') {
    const deviceStore = useDeviceStore();
    const res = await syncApi.resolveConflict(conflictId, winner, deviceStore.currentDeviceId);
    if (res.data.success) {
      await fetchConflicts();
      ElMessage.success('冲突已解决');
    }
  }

  return {
    tasks,
    conflicts,
    wsStatus,
    lastSyncAt,
    syncEvents,
    pendingConflicts,
    activeTasks,
    connectWs,
    disconnectWs,
    fetchTasks,
    fetchConflicts,
    triggerSync,
    resolveConflict,
  };
});
