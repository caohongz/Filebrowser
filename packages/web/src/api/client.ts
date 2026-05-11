import axios from 'axios';

/** 统一 API 响应格式 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
  meta?: { total?: number; page?: number; pageSize?: number };
}

export interface DataItem {
  id: string;
  deviceId: string;
  source: string;
  type: string;
  content: string;
  metadata: Record<string, unknown>;
  hash: string;
  version: number;
  encrypted: boolean;
  createdAt: string;
  updatedAt: string;
  syncedAt?: string;
  tags: string[];
}

export interface Device {
  id: string;
  name: string;
  platform: string;
  userAgent: string;
  publicKey: string;
  registeredAt: string;
  lastSeenAt: string;
  isOnline: boolean;
}

export interface SyncTask {
  id: string;
  deviceId: string;
  status: string;
  direction: string;
  conflictStrategy: string;
  totalItems: number;
  syncedItems: number;
  failedItems: number;
  startedAt: string;
  completedAt?: string;
  error?: string;
}

export interface SyncConflict {
  id: string;
  itemId: string;
  localVersion: DataItem;
  remoteVersion: DataItem;
  strategy: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

// Axios 实例
const http = axios.create({
  baseURL: '/api',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// 请求拦截器：注入 JWT
http.interceptors.request.use((config) => {
  const token = localStorage.getItem('ppot_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 响应拦截器：处理 401
http.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('ppot_token');
      localStorage.removeItem('ppot_device_id');
    }
    return Promise.reject(err);
  },
);

// ==================== API 方法 ====================

/** 设备 API */
export const deviceApi = {
  register: (data: { name: string; platform: string; userAgent: string; publicKey: string }) =>
    http.post<ApiResponse<Device>>('/devices/register', data),
  list: () => http.get<ApiResponse<Device[]>>('/devices'),
  get: (id: string) => http.get<ApiResponse<Device>>(`/devices/${id}`),
  heartbeat: (id: string) => http.patch<ApiResponse>(`/devices/${id}/heartbeat`),
};

/** 认证 API */
export const authApi = {
  login: (deviceId: string) =>
    http.post<ApiResponse<{ token: string; deviceId: string; deviceName: string }>>('/auth/login', { deviceId }),
};

/** 数据项 API */
export const dataApi = {
  list: (params?: Record<string, string | number>) =>
    http.get<ApiResponse<DataItem[]>>('/data', { params }),
  get: (id: string) => http.get<ApiResponse<DataItem>>(`/data/${id}`),
  create: (item: Partial<DataItem>) => http.post<ApiResponse<DataItem>>('/data', item),
  update: (id: string, item: Partial<DataItem>) => http.put<ApiResponse<DataItem>>(`/data/${id}`, item),
  delete: (id: string) => http.delete<ApiResponse>(`/data/${id}`),
  versions: (id: string) => http.get<ApiResponse>(`/data/${id}/versions`),
};

/** 同步 API */
export const syncApi = {
  push: (deviceId: string, items: DataItem[], conflictStrategy?: string) =>
    http.post<ApiResponse<SyncTask>>('/sync/push', { deviceId, items, conflictStrategy }),
  pull: (deviceId: string, filter?: Record<string, unknown>) =>
    http.post<ApiResponse<DataItem[]>>('/sync/pull', { deviceId, filter }),
  tasks: () => http.get<ApiResponse<SyncTask[]>>('/sync/tasks'),
  task: (id: string) => http.get<ApiResponse<SyncTask>>(`/sync/tasks/${id}`),
  conflicts: () => http.get<ApiResponse<SyncConflict[]>>('/sync/conflicts'),
  resolveConflict: (id: string, winner: 'local' | 'remote', resolvedBy: string) =>
    http.post<ApiResponse>(`/sync/conflicts/${id}/resolve`, { winner, resolvedBy }),
};
