import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { deviceApi, authApi, type Device } from '../api/client';
import { ElMessage } from 'element-plus';

export const useDeviceStore = defineStore('device', () => {
  const devices = ref<Device[]>([]);
  const currentDeviceId = ref<string>(localStorage.getItem('ppot_device_id') || '');
  const token = ref<string>(localStorage.getItem('ppot_token') || '');
  const loading = ref(false);

  const isLoggedIn = computed(() => !!token.value && !!currentDeviceId.value);
  const currentDevice = computed(() =>
    devices.value.find((d) => d.id === currentDeviceId.value),
  );
  const onlineDevices = computed(() => devices.value.filter((d) => d.isOnline));

  /** 注册新设备并自动登录 */
  async function registerAndLogin(data: {
    name: string;
    platform: string;
    userAgent?: string;
    publicKey?: string;
  }) {
    loading.value = true;
    try {
      const regRes = await deviceApi.register({
        name: data.name,
        platform: data.platform,
        userAgent: data.userAgent || navigator.userAgent,
        publicKey: data.publicKey || 'DEMO_PUBLIC_KEY',
      });

      if (!regRes.data.success || !regRes.data.data) {
        throw new Error(regRes.data.error?.message || '注册失败');
      }

      const device = regRes.data.data;

      // 自动登录
      const loginRes = await authApi.login(device.id);
      if (!loginRes.data.success || !loginRes.data.data) {
        throw new Error('登录失败');
      }

      token.value = loginRes.data.data.token;
      currentDeviceId.value = device.id;
      localStorage.setItem('ppot_token', token.value);
      localStorage.setItem('ppot_device_id', device.id);

      await fetchDevices();
      ElMessage.success(`设备「${device.name}」注册成功`);
      return device;
    } finally {
      loading.value = false;
    }
  }

  /** 快速登录（设备已注册） */
  async function login(deviceId: string) {
    const res = await authApi.login(deviceId);
    if (res.data.success && res.data.data) {
      token.value = res.data.data.token;
      currentDeviceId.value = deviceId;
      localStorage.setItem('ppot_token', token.value);
      localStorage.setItem('ppot_device_id', deviceId);
    }
  }

  /** 登出 */
  function logout() {
    token.value = '';
    currentDeviceId.value = '';
    localStorage.removeItem('ppot_token');
    localStorage.removeItem('ppot_device_id');
  }

  /** 获取设备列表 */
  async function fetchDevices() {
    try {
      const res = await deviceApi.list();
      if (res.data.success && res.data.data) {
        devices.value = res.data.data;
      }
    } catch (error) {
      console.error('获取设备列表失败:', error);
    }
  }

  /** 发送心跳 */
  async function sendHeartbeat() {
    if (currentDeviceId.value) {
      await deviceApi.heartbeat(currentDeviceId.value);
    }
  }

  return {
    devices,
    currentDeviceId,
    token,
    loading,
    isLoggedIn,
    currentDevice,
    onlineDevices,
    registerAndLogin,
    login,
    logout,
    fetchDevices,
    sendHeartbeat,
  };
});
