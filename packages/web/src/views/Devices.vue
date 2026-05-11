<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useDeviceStore } from '../stores/device';
import { ElMessage, ElMessageBox } from 'element-plus';
import type { Device } from '../api/client';

const deviceStore = useDeviceStore();
const showRegisterDialog = ref(false);
const selectedDevice = ref<Device | null>(null);
const showDetailDrawer = ref(false);

const form = ref({
  name: '',
  platform: navigator.platform.includes('Win') ? 'windows' : navigator.platform.includes('Mac') ? 'macos' : 'linux',
});

const platforms = [
  { value: 'windows', label: 'Windows' },
  { value: 'macos', label: 'macOS' },
  { value: 'linux', label: 'Linux' },
  { value: 'ios', label: 'iOS' },
  { value: 'android', label: 'Android' },
  { value: 'web', label: 'Web' },
];

const platformIcons: Record<string, string> = {
  windows: '🖥️', macos: '🍎', linux: '🐧', ios: '📱', android: '🤖', web: '🌐',
};

async function registerDevice() {
  if (!form.value.name.trim()) {
    ElMessage.warning('请输入设备名称');
    return;
  }
  try {
    await deviceStore.registerAndLogin(form.value);
    showRegisterDialog.value = false;
    form.value.name = '';
  } catch (error) {
    ElMessage.error('注册失败: ' + (error instanceof Error ? error.message : '未知错误'));
  }
}

function openDetail(device: Device) {
  selectedDevice.value = device;
  showDetailDrawer.value = true;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString('zh-CN');
}

onMounted(() => {
  deviceStore.fetchDevices();
});
</script>

<template>
  <div class="page-wrapper">
    <div class="page-header">
      <div>
        <h1 class="page-title">设备管理</h1>
        <p class="page-subtitle">管理参与同步的设备</p>
      </div>
      <el-button type="primary" class="btn-primary" @click="showRegisterDialog = true">
        <el-icon><Plus /></el-icon> 注册新设备
      </el-button>
    </div>

    <!-- 设备卡片网格 -->
    <el-row :gutter="16" v-if="deviceStore.devices.length > 0">
      <el-col :span="8" v-for="device in deviceStore.devices" :key="device.id" style="margin-bottom: 16px">
        <div class="device-card" :class="{ online: device.isOnline, current: device.id === deviceStore.currentDeviceId }">
          <div class="device-card-header">
            <span class="platform-icon">{{ platformIcons[device.platform] || '💻' }}</span>
            <div class="device-info">
              <div class="device-name">{{ device.name }}</div>
              <div class="device-platform">{{ device.platform }}</div>
            </div>
            <div class="status-dot" :class="{ online: device.isOnline }"></div>
          </div>
          <div class="device-meta">
            <div class="meta-item">
              <span class="meta-label">设备 ID</span>
              <span class="meta-value mono">{{ device.id.substring(0, 8) }}...</span>
            </div>
            <div class="meta-item">
              <span class="meta-label">最后活跃</span>
              <span class="meta-value">{{ formatTime(device.lastSeenAt) }}</span>
            </div>
          </div>
          <div class="device-card-footer">
            <el-tag v-if="device.id === deviceStore.currentDeviceId" type="success" size="small">当前设备</el-tag>
            <el-tag :type="device.isOnline ? 'success' : 'info'" size="small">
              {{ device.isOnline ? '在线' : '离线' }}
            </el-tag>
            <el-button link size="small" @click="openDetail(device)">查看详情</el-button>
          </div>
        </div>
      </el-col>
    </el-row>

    <el-empty v-else description="暂无注册设备" :image-size="120">
      <el-button type="primary" class="btn-primary" @click="showRegisterDialog = true">注册第一台设备</el-button>
    </el-empty>

    <!-- 注册设备弹窗 -->
    <el-dialog v-model="showRegisterDialog" title="注册新设备" width="480px">
      <el-form label-position="top">
        <el-form-item label="设备名称" required>
          <el-input v-model="form.name" placeholder="例：我的笔记本电脑" clearable />
        </el-form-item>
        <el-form-item label="平台">
          <el-select v-model="form.platform" style="width: 100%">
            <el-option v-for="p in platforms" :key="p.value" :label="p.label" :value="p.value" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showRegisterDialog = false">取消</el-button>
        <el-button type="primary" class="btn-primary" :loading="deviceStore.loading" @click="registerDevice">
          注册并登录
        </el-button>
      </template>
    </el-dialog>

    <!-- 设备详情抽屉 -->
    <el-drawer v-model="showDetailDrawer" title="设备详情" :size="420" v-if="selectedDevice">
      <div class="detail-content">
        <div class="detail-icon">{{ platformIcons[selectedDevice.platform] || '💻' }}</div>
        <h2 class="detail-name">{{ selectedDevice.name }}</h2>
        <el-descriptions :column="1" border>
          <el-descriptions-item label="设备 ID">
            <code class="mono">{{ selectedDevice.id }}</code>
          </el-descriptions-item>
          <el-descriptions-item label="平台">{{ selectedDevice.platform }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="selectedDevice.isOnline ? 'success' : 'info'">
              {{ selectedDevice.isOnline ? '在线' : '离线' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="注册时间">{{ formatTime(selectedDevice.registeredAt) }}</el-descriptions-item>
          <el-descriptions-item label="最后活跃">{{ formatTime(selectedDevice.lastSeenAt) }}</el-descriptions-item>
          <el-descriptions-item label="User Agent">
            <span style="font-size: 11px; word-break: break-all">{{ selectedDevice.userAgent }}</span>
          </el-descriptions-item>
        </el-descriptions>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.page-wrapper { padding: 24px; max-width: 1400px; }
.page-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 24px; }
.page-title { margin: 0; font-size: 24px; font-weight: 700; color: var(--ppot-text-primary); }
.page-subtitle { margin: 4px 0 0; color: var(--ppot-text-secondary); font-size: 13px; }

.device-card {
  background: var(--ppot-bg-card);
  border: 1px solid var(--ppot-border);
  border-radius: 12px;
  padding: 20px;
  transition: all 0.2s;
  cursor: default;
}
.device-card:hover { transform: translateY(-2px); box-shadow: 0 8px 24px rgba(0,0,0,0.3); }
.device-card.current { border-color: var(--ppot-accent); box-shadow: 0 0 0 1px var(--ppot-accent); }
.device-card.online .device-name { color: var(--ppot-text-primary); }

.device-card-header { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.platform-icon { font-size: 32px; line-height: 1; }
.device-info { flex: 1; }
.device-name { font-size: 16px; font-weight: 600; color: var(--ppot-text-primary); }
.device-platform { font-size: 12px; color: var(--ppot-text-secondary); text-transform: capitalize; }
.status-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--ppot-border); flex-shrink: 0; }
.status-dot.online { background: var(--ppot-success); box-shadow: 0 0 6px var(--ppot-success); }

.device-meta { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
.meta-item { display: flex; justify-content: space-between; align-items: center; }
.meta-label { font-size: 12px; color: var(--ppot-text-secondary); }
.meta-value { font-size: 12px; color: var(--ppot-text-primary); }
.mono { font-family: monospace; }

.device-card-footer { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.detail-content { padding: 0 4px; }
.detail-icon { text-align: center; font-size: 64px; margin-bottom: 16px; }
.detail-name { text-align: center; margin: 0 0 24px; color: var(--ppot-text-primary); font-size: 20px; }
</style>
