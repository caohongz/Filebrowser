<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useDeviceStore } from '../stores/device';
import { useSyncStore } from '../stores/sync';
import { dataApi } from '../api/client';

const deviceStore = useDeviceStore();
const syncStore = useSyncStore();

const stats = ref({ devices: 0, dataItems: 0, todaySyncs: 0, pendingConflicts: 0 });
const recentItems = ref<Array<{ id: string; source: string; type: string; updatedAt: string; tags: string[] }>>([]);
const loading = ref(false);

async function loadData() {
  loading.value = true;
  try {
    await deviceStore.fetchDevices();
    await syncStore.fetchTasks();
    await syncStore.fetchConflicts();

    const itemsRes = await dataApi.list({ limit: 10 });
    if (itemsRes.data.success && itemsRes.data.data) {
      recentItems.value = itemsRes.data.data;
    }

    const today = new Date().toISOString().split('T')[0];
    stats.value = {
      devices: deviceStore.devices.length,
      dataItems: itemsRes.data.meta?.total || recentItems.value.length,
      todaySyncs: syncStore.tasks.filter((t) => t.startedAt.startsWith(today)).length,
      pendingConflicts: syncStore.pendingConflicts.length,
    };
  } finally {
    loading.value = false;
  }
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function typeColor(type: string) {
  const colors: Record<string, string> = {
    file: 'info', text: 'success', bookmark: 'warning', note: '', config: 'danger',
  };
  return colors[type] || '';
}

onMounted(() => {
  loadData();
  syncStore.connectWs();
});
</script>

<template>
  <div class="page-wrapper">
    <!-- 页面标题 -->
    <div class="page-header">
      <div>
        <h1 class="page-title">仪表盘</h1>
        <p class="page-subtitle">PPOT 系统运行概览</p>
      </div>
      <el-button type="primary" class="btn-primary" :loading="loading" @click="loadData">
        <el-icon><Refresh /></el-icon> 刷新
      </el-button>
    </div>

    <!-- 统计卡片 -->
    <el-row :gutter="16" class="stats-row">
      <el-col :span="6">
        <div class="stat-card">
          <div class="stat-icon" style="color: var(--ppot-accent-light)"><el-icon size="28"><Monitor /></el-icon></div>
          <div class="stat-value">{{ stats.devices }}</div>
          <div class="stat-label">已注册设备</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card">
          <div class="stat-icon" style="color: var(--ppot-success)"><el-icon size="28"><Grid /></el-icon></div>
          <div class="stat-value">{{ stats.dataItems }}</div>
          <div class="stat-label">数据项总量</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card">
          <div class="stat-icon" style="color: var(--ppot-warning)"><el-icon size="28"><DataLine /></el-icon></div>
          <div class="stat-value">{{ stats.todaySyncs }}</div>
          <div class="stat-label">今日同步次数</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card" :class="{ 'conflict-card': stats.pendingConflicts > 0 }">
          <div class="stat-icon" style="color: var(--ppot-error)"><el-icon size="28"><Warning /></el-icon></div>
          <div class="stat-value">{{ stats.pendingConflicts }}</div>
          <div class="stat-label">待解决冲突</div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="16" style="margin-top: 16px">
      <!-- 同步事件时间线 -->
      <el-col :span="12">
        <el-card class="panel-card">
          <template #header>
            <div class="panel-header">
              <span>同步活动</span>
              <el-tag :type="syncStore.wsStatus === 'connected' ? 'success' : 'info'" size="small">
                {{ syncStore.wsStatus === 'connected' ? '实时' : '离线' }}
              </el-tag>
            </div>
          </template>
          <div v-if="syncStore.syncEvents.length === 0" class="empty-hint">暂无同步事件</div>
          <el-timeline v-else>
            <el-timeline-item
              v-for="(event, i) in syncStore.syncEvents.slice(0, 8)"
              :key="i"
              :type="event.type === 'sync:error' ? 'danger' : event.type === 'sync:conflict' ? 'warning' : 'primary'"
              :timestamp="formatTime(event.time)"
              placement="top"
              size="small"
            >
              {{ event.message }}
            </el-timeline-item>
          </el-timeline>
        </el-card>
      </el-col>

      <!-- 最近数据项 -->
      <el-col :span="12">
        <el-card class="panel-card">
          <template #header>
            <div class="panel-header">
              <span>最近数据项</span>
              <router-link to="/data" style="color: var(--ppot-accent-light); font-size: 13px">
                查看全部 →
              </router-link>
            </div>
          </template>
          <div v-if="recentItems.length === 0" class="empty-hint">暂无数据</div>
          <div v-else class="recent-list">
            <div v-for="item in recentItems" :key="item.id" class="recent-item">
              <el-tag :type="typeColor(item.type)" size="small" class="item-type">{{ item.type }}</el-tag>
              <span class="item-source">{{ item.source }}</span>
              <span class="item-time">{{ formatTime(item.updatedAt) }}</span>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<style scoped>
.page-wrapper {
  padding: 24px;
  max-width: 1400px;
}

.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 24px;
}

.page-title {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  color: var(--ppot-text-primary);
}

.page-subtitle {
  margin: 4px 0 0;
  color: var(--ppot-text-secondary);
  font-size: 13px;
}

.stats-row {
  margin-bottom: 0;
}

.stat-card {
  cursor: default;
}

.conflict-card {
  border-color: var(--ppot-error) !important;
  box-shadow: 0 0 12px rgba(225, 112, 85, 0.2);
}

.stat-icon {
  margin-bottom: 8px;
}

.panel-card {
  height: 360px;
  overflow: hidden;
}

.panel-card :deep(.el-card__body) {
  height: calc(100% - 56px);
  overflow-y: auto;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--ppot-text-primary);
  font-weight: 600;
}

.empty-hint {
  color: var(--ppot-text-secondary);
  text-align: center;
  padding: 32px 0;
  font-size: 13px;
}

.recent-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.recent-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 6px;
  background-color: rgba(108, 92, 231, 0.05);
  border: 1px solid var(--ppot-border);
}

.item-source {
  flex: 1;
  font-size: 13px;
  color: var(--ppot-text-primary);
}

.item-time {
  font-size: 12px;
  color: var(--ppot-text-secondary);
  white-space: nowrap;
}
</style>
