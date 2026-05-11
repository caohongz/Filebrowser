<script setup lang="ts">
import { RouterView } from 'vue-router';
import { useRouter, useRoute } from 'vue-router';
import { ref, computed } from 'vue';
import { useSyncStore } from './stores/sync';
import SyncStatus from './components/SyncStatus.vue';

const router = useRouter();
const route = useRoute();
const syncStore = useSyncStore();
const menuCollapsed = ref(false);

const activeMenu = computed(() => route.path);

const menuItems = [
  { path: '/', icon: 'DataLine', label: '仪表盘' },
  { path: '/devices', icon: 'Monitor', label: '设备管理' },
  { path: '/data', icon: 'Grid', label: '数据管理' },
  { path: '/settings', icon: 'Setting', label: '系统设置' },
];

function navigate(path: string) {
  router.push(path);
}
</script>

<template>
  <div class="app-layout">
    <!-- 侧边栏 -->
    <aside class="sidebar" :class="{ collapsed: menuCollapsed }">
      <!-- Logo -->
      <div class="sidebar-logo" @click="navigate('/')">
        <div class="logo-icon">P</div>
        <span v-if="!menuCollapsed" class="logo-text">PPOT</span>
      </div>

      <!-- 导航菜单 -->
      <nav class="sidebar-nav">
        <div
          v-for="item in menuItems"
          :key="item.path"
          class="nav-item"
          :class="{ active: activeMenu === item.path }"
          @click="navigate(item.path)"
        >
          <el-icon class="nav-icon"><component :is="item.icon" /></el-icon>
          <span v-if="!menuCollapsed" class="nav-label">{{ item.label }}</span>
        </div>
      </nav>

      <!-- 底部同步状态 -->
      <div class="sidebar-footer">
        <SyncStatus :collapsed="menuCollapsed" />
        <div class="collapse-btn" @click="menuCollapsed = !menuCollapsed">
          <el-icon>
            <ArrowLeft v-if="!menuCollapsed" />
            <ArrowRight v-else />
          </el-icon>
        </div>
      </div>
    </aside>

    <!-- 主内容区 -->
    <main class="main-content">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.app-layout {
  display: flex;
  min-height: 100vh;
  background-color: var(--ppot-bg-primary);
}

.sidebar {
  width: 220px;
  min-height: 100vh;
  background-color: var(--ppot-bg-card);
  border-right: 1px solid var(--ppot-border);
  display: flex;
  flex-direction: column;
  transition: width 0.3s ease;
  flex-shrink: 0;
}

.sidebar.collapsed {
  width: 64px;
}

.sidebar-logo {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 16px;
  cursor: pointer;
  border-bottom: 1px solid var(--ppot-border);
}

.logo-icon {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: linear-gradient(135deg, var(--ppot-accent), var(--ppot-accent-hover));
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 18px;
  color: #fff;
  flex-shrink: 0;
}

.logo-text {
  font-size: 18px;
  font-weight: 700;
  background: linear-gradient(135deg, var(--ppot-accent-light), #fff);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  white-space: nowrap;
}

.sidebar-nav {
  flex: 1;
  padding: 12px 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  cursor: pointer;
  color: var(--ppot-text-secondary);
  transition: all 0.2s;
  white-space: nowrap;
}

.nav-item:hover {
  background-color: rgba(108, 92, 231, 0.1);
  color: var(--ppot-text-primary);
}

.nav-item.active {
  background: linear-gradient(135deg, rgba(108, 92, 231, 0.2), rgba(108, 92, 231, 0.05));
  color: var(--ppot-accent-light);
  border-left: 3px solid var(--ppot-accent);
}

.nav-icon {
  font-size: 18px;
  flex-shrink: 0;
}

.nav-label {
  font-size: 14px;
  font-weight: 500;
}

.sidebar-footer {
  padding: 12px 8px;
  border-top: 1px solid var(--ppot-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.collapse-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px;
  border-radius: 6px;
  cursor: pointer;
  color: var(--ppot-text-secondary);
  transition: all 0.2s;
}

.collapse-btn:hover {
  background-color: rgba(108, 92, 231, 0.1);
  color: var(--ppot-accent-light);
}

.main-content {
  flex: 1;
  overflow-y: auto;
  min-height: 100vh;
}
</style>
