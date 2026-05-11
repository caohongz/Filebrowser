<script setup lang="ts">
import type { Device } from '../api/client';

const props = defineProps<{
  device: Device;
  isCurrent?: boolean;
}>();

const emit = defineEmits<{
  click: [device: Device];
}>();

const platformIcons: Record<string, string> = {
  windows: '🖥️', macos: '🍎', linux: '🐧', ios: '📱', android: '🤖', web: '🌐',
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
</script>

<template>
  <div
    class="device-card"
    :class="{ online: device.isOnline, current: isCurrent }"
    @click="emit('click', device)"
  >
    <div class="card-header">
      <span class="platform-icon">{{ platformIcons[device.platform] || '💻' }}</span>
      <div class="device-info">
        <div class="device-name">{{ device.name }}</div>
        <div class="device-platform">{{ device.platform }}</div>
      </div>
      <div class="status-dot" :class="{ online: device.isOnline }" :title="device.isOnline ? '在线' : '离线'"></div>
    </div>
    <div class="card-footer">
      <span class="last-seen">活跃于 {{ formatTime(device.lastSeenAt) }}</span>
      <el-tag v-if="isCurrent" type="success" size="small">当前</el-tag>
    </div>
  </div>
</template>

<style scoped>
.device-card {
  background: var(--ppot-bg-card);
  border: 1px solid var(--ppot-border);
  border-radius: 10px;
  padding: 16px;
  cursor: pointer;
  transition: all 0.2s;
}
.device-card:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(0,0,0,0.3); }
.device-card.current { border-color: var(--ppot-accent); }
.card-header { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.platform-icon { font-size: 28px; }
.device-info { flex: 1; min-width: 0; }
.device-name { font-size: 15px; font-weight: 600; color: var(--ppot-text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.device-platform { font-size: 12px; color: var(--ppot-text-secondary); text-transform: capitalize; }
.status-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--ppot-border); flex-shrink: 0; }
.status-dot.online { background: var(--ppot-success); box-shadow: 0 0 6px var(--ppot-success); animation: pulse 2s infinite; }
.card-footer { display: flex; justify-content: space-between; align-items: center; }
.last-seen { font-size: 12px; color: var(--ppot-text-secondary); }

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
}
</style>
