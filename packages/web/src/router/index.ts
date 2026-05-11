import { createRouter, createWebHistory } from 'vue-router';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'dashboard',
      component: () => import('../views/Dashboard.vue'),
      meta: { title: '仪表盘' },
    },
    {
      path: '/devices',
      name: 'devices',
      component: () => import('../views/Devices.vue'),
      meta: { title: '设备管理' },
    },
    {
      path: '/data',
      name: 'data',
      component: () => import('../views/DataItems.vue'),
      meta: { title: '数据管理' },
    },
    {
      path: '/settings',
      name: 'settings',
      component: () => import('../views/Settings.vue'),
      meta: { title: '系统设置' },
    },
  ],
});

// 更新页面标题
router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} - PPOT` : 'PPOT';
});

export default router;
