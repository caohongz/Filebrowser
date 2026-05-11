/**
 * @ppot/types - PPOT 系统核心类型定义
 * 所有包共享的接口、枚举和工具类型均在此定义
 */

// ===================== 数据项 =====================

/**
 * DataItem - 系统中所有数据的统一抽象模型
 * 无论是文件、剪贴板内容、书签还是笔记，都以此格式存储和传输
 */
export interface DataItem {
  /** UUID v4 唯一标识 */
  id: string;
  /** 数据来源设备 ID */
  deviceId: string;
  /** 数据源类型标识符 (file/clipboard/note/bookmark) */
  source: string;
  /** 数据分类类型 */
  type: DataItemType;
  /** 序列化内容（encrypted=true 时为加密后的 base64） */
  content: string;
  /** 扩展元数据，用于存储类型特定的附加信息 */
  metadata: Record<string, unknown>;
  /** SHA-256 内容哈希，用于快速冲突检测 */
  hash: string;
  /** 乐观锁版本号，每次更新递增 */
  version: number;
  /** 标记内容是否已通过 AES-256-GCM 加密 */
  encrypted: boolean;
  /** 创建时间 ISO 8601 */
  createdAt: string;
  /** 最后更新时间 ISO 8601 */
  updatedAt: string;
  /** 最后成功同步时间 ISO 8601 */
  syncedAt?: string;
  /** 分类标签列表 */
  tags: string[];
}

/** 数据项类型枚举 */
export enum DataItemType {
  FILE = 'file',
  TEXT = 'text',
  BOOKMARK = 'bookmark',
  NOTE = 'note',
  CONFIG = 'config',
}

// ===================== 设备 =====================

/**
 * Device - 参与同步的设备信息
 * 每台设备拥有唯一 ID 和 RSA 密钥对，公钥存服务端用于加密密钥交换
 */
export interface Device {
  /** UUID v4 设备唯一标识 */
  id: string;
  /** 用户自定义设备名称 */
  name: string;
  /** 运行平台 (windows/macos/linux/ios/android/web) */
  platform: string;
  /** 浏览器或运行时 User-Agent 字符串 */
  userAgent: string;
  /** RSA 公钥 PEM 格式，用于加密密钥协商 */
  publicKey: string;
  /** 设备首次注册时间 */
  registeredAt: string;
  /** 最后心跳时间 */
  lastSeenAt: string;
  /** 当前在线状态（由服务器维护） */
  isOnline: boolean;
}

// ===================== 同步任务 =====================

/**
 * SyncTask - 同步操作的执行记录
 * 每次触发同步（push/pull/bidirectional）都会创建一个 SyncTask
 */
export interface SyncTask {
  id: string;
  deviceId: string;
  status: SyncStatus;
  direction: SyncDirection;
  conflictStrategy: ConflictStrategy;
  totalItems: number;
  syncedItems: number;
  failedItems: number;
  startedAt: string;
  completedAt?: string;
  error?: string;
}

/** 同步任务状态 */
export enum SyncStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CONFLICT = 'conflict',
}

/** 同步方向 */
export enum SyncDirection {
  PUSH = 'push',
  PULL = 'pull',
  BIDIRECTIONAL = 'bidirectional',
}

/** 冲突解决策略 */
export enum ConflictStrategy {
  /** 最后写入胜出（按 updatedAt 时间戳比较） */
  LAST_WRITE_WINS = 'last_write_wins',
  /** 先写入的版本优先 */
  FIRST_WRITE_WINS = 'first_write_wins',
  /** 人工介入解决 */
  MANUAL = 'manual',
}

// ===================== 冲突记录 =====================

/**
 * SyncConflict - 同步冲突记录
 * 当本地与远程版本的 hash 和 updatedAt 均不同时，产生冲突
 */
export interface SyncConflict {
  id: string;
  itemId: string;
  localVersion: DataItem;
  remoteVersion: DataItem;
  strategy: ConflictStrategy;
  resolvedAt?: string;
  /** 解决冲突的设备 ID */
  resolvedBy?: string;
}

// ===================== 存储适配器接口 =====================

/**
 * IStorageAdapter - 存储后端统一接口
 * 实现此接口可接入任意存储后端（本地文件、SQLite、云端等）
 */
export interface IStorageAdapter {
  /** 适配器名称，用于日志和调试 */
  readonly name: string;
  /** 存储类型标识 */
  readonly type: StorageType;
  /** 初始化存储（建库、建目录等） */
  init(): Promise<void>;
  /** 按 ID 获取单个数据项 */
  get(id: string): Promise<DataItem | null>;
  /** 批量按 ID 获取 */
  getMany(ids: string[]): Promise<DataItem[]>;
  /** 列表查询，支持过滤条件 */
  list(filter?: DataItemFilter): Promise<DataItem[]>;
  /** 写入或更新单个数据项 */
  put(item: DataItem): Promise<void>;
  /** 批量写入 */
  putMany(items: DataItem[]): Promise<void>;
  /** 删除数据项 */
  delete(id: string): Promise<void>;
  /** 检查数据项是否存在 */
  exists(id: string): Promise<boolean>;
  /** 统计满足条件的数据项数量 */
  count(filter?: DataItemFilter): Promise<number>;
  /** 销毁适配器（关闭连接、释放资源） */
  destroy(): Promise<void>;
}

/** 存储后端类型 */
export enum StorageType {
  LOCAL_FILE = 'local_file',
  SQLITE = 'sqlite',
  REMOTE = 'remote',
}

// ===================== 数据源适配器接口 =====================

/**
 * ISourceAdapter - 数据采集源统一接口
 * 实现此接口可接入任意数据来源（文件系统、剪贴板、浏览器书签等）
 */
export interface ISourceAdapter {
  /** 数据源名称 */
  readonly name: string;
  /** 数据源类型标识符 */
  readonly sourceType: string;
  /** 检查当前环境是否支持此数据源 */
  isAvailable(): Promise<boolean>;
  /** 读取数据，返回标准化的 DataItem 列表 */
  read(options?: SourceReadOptions): Promise<DataItem[]>;
  /**
   * 监听数据变化（可选实现）
   * @returns 取消监听的函数
   */
  watch?(callback: (items: DataItem[]) => void): () => void;
}

// ===================== 过滤和选项 =====================

/** 数据项查询过滤条件 */
export interface DataItemFilter {
  deviceId?: string;
  source?: string;
  type?: DataItemType;
  tags?: string[];
  /** 只返回此时间戳之后更新的数据 */
  since?: string;
  limit?: number;
  offset?: number;
}

/** 数据源读取选项 */
export interface SourceReadOptions {
  limit?: number;
  /** 增量读取起始时间 */
  since?: string;
}

// ===================== 版本仓库接口 =====================

/** 版本快照记录 */
export interface VersionRecord {
  version: number;
  snapshot: DataItem;
  createdAt: string;
}

/**
 * IVersionRepository - 版本历史存储接口
 * 解耦 VersionManager 与具体存储实现
 */
export interface IVersionRepository {
  save(itemId: string, record: VersionRecord): void;
  findByItemId(itemId: string, limit?: number): VersionRecord[];
}

// ===================== 同步事件 =====================

/**
 * SyncEvent - 同步过程中发出的事件类型
 * 使用判别联合（Discriminated Union）模式，便于类型安全的事件处理
 */
export type SyncEvent =
  | { type: 'sync:start'; task: SyncTask }
  | { type: 'sync:progress'; task: SyncTask; item: DataItem }
  | { type: 'sync:conflict'; conflict: SyncConflict }
  | { type: 'sync:complete'; task: SyncTask }
  | { type: 'sync:error'; task: SyncTask; error: Error };

// ===================== API 响应格式 =====================

/**
 * ApiResponse - 统一 HTTP API 响应格式
 * 所有 REST 端点均返回此格式，便于客户端统一处理
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
  meta?: {
    total?: number;
    page?: number;
    pageSize?: number;
  };
}

// ===================== WebSocket 消息 =====================

/** WebSocket 实时推送消息格式 */
export interface WsMessage {
  type: string;
  payload: unknown;
  timestamp: string;
}
