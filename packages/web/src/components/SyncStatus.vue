<script setup lang="ts">
import { computed } from 'vue';
import { useSyncStore } from '../stores/sync';

const props = defineProps<{
  collapsed: boolean;
}>();

const syncStore = useSyncStore();

const wsConnected = computed(() => syncStore.wsStatus === 'connected');

const lastEvent = computed(() => {
  if (syncStore.syncEvents.length === 0) return null;
  return syncStore.syncEvents[0];
});

const statusText = computed(() => {
  if (!wsConnected.value) return '未连接';
  if (lastEvent.value) {
    return new Date(lastEvent.value.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  }
  return '已连接';
});
</script>

<template>
  <div class="sync-status" :class="{ collapsed }">
    <div class="status-dot" :class="{ connected: wsConnected }"></div>
    <template v-if="!collapsed">
      <div class="status-text">
        <span class="status-label">{{ wsConnected ? '实时同步' : '同步断开' }}</span>
        <span class="status-time">{{ statusText }}</span>
      </div>
      <el-button
        v-if="!wsConnected"
        link
        size="small"
        style="color: var(--ppot-accent-light); padding: 0"
        @click="syncStore.connectWs()"
      >
        重连
      </el-button>
    </template>
  </div>
</template>

<style scoped>
.sync-status {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: rgba(108, 92, 231, 0.08);
  border: 1px solid rgba(108, 92, 231, 0.15);
  transition: all 0.2s;
}
.sync-status.collapsed {
  justify-content: center;
  padding: 10px;
}
.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ppot-text-secondary);
  flex-shrink: 0;
}
.status-dot.connected {
  background: var(--ppot-success);
  box-shadow: 0 0 6px var(--ppot-success);
  animation: pulse 2s infinite;
}
.status-text {
  flex: 1;
  min-width: 0;
}
.status-label {
  display: block;
  font-size: 12px;
  color: var(--ppot-text-primary);
  font-weight: 500;
}
.status-time {
  display: block;
  font-size: 11px;
  color: var(--ppot-text-secondary);
  margin-top: 1px;
}
@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}
</style>
