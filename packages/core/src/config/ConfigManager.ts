import fs from 'fs';
import path from 'path';
import deepmerge from 'deepmerge';

/** 系统默认配置 */
const DEFAULT_CONFIG = {
  sync: {
    /** 自动同步间隔（毫秒） */
    interval: 30000,
    /** 默认冲突策略 */
    conflictStrategy: 'last_write_wins',
    /** 推送时是否自动加密 */
    encryptOnPush: false,
  },
  storage: {
    /** 存储类型: 'sqlite' | 'local_file' */
    type: 'sqlite',
    /** 数据目录（相对于工作目录） */
    dataDir: './data',
  },
  encryption: {
    enabled: false,
    algorithm: 'aes-256-gcm',
  },
  server: {
    port: 3000,
    corsOrigin: 'http://localhost:5173',
  },
};

export type AppConfig = typeof DEFAULT_CONFIG;

/**
 * ConfigManager - 系统配置读写管理
 *
 * 设计思路：
 * - 配置存储在 config.json 文件中，首次启动自动创建默认配置
 * - 支持点号路径访问，如 get('sync.interval')
 * - 使用 deepmerge 将用户配置与默认配置合并，保证向后兼容
 * - 支持热更新：set() 后立即写入磁盘
 */
export class ConfigManager {
  private config: AppConfig;
  private readonly configPath: string;

  constructor(configDir: string) {
    this.configPath = path.join(configDir, 'config.json');
    this.config = DEFAULT_CONFIG;
    this.load();
  }

  /** 从磁盘加载配置，合并默认值 */
  private load(): void {
    try {
      if (fs.existsSync(this.configPath)) {
        const raw = fs.readFileSync(this.configPath, 'utf8');
        const userConfig = JSON.parse(raw);
        // 深度合并：用户配置覆盖默认配置，但默认配置补全缺失字段
        this.config = deepmerge(DEFAULT_CONFIG, userConfig, {
          arrayMerge: (_dest, source) => source,
        });
      } else {
        // 首次启动：写入默认配置
        this.save();
      }
    } catch (error) {
      console.warn('[ConfigManager] 配置加载失败，使用默认配置:', error);
      this.config = DEFAULT_CONFIG;
    }
  }

  /** 将当前配置写入磁盘 */
  private save(): void {
    const dir = path.dirname(this.configPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf8');
  }

  /**
   * 按点号路径获取配置值
   * @example get('sync.interval') => 30000
   */
  get<T = unknown>(keyPath: string): T {
    const keys = keyPath.split('.');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let current: any = this.config;
    for (const key of keys) {
      if (current === null || current === undefined || typeof current !== 'object') {
        return undefined as T;
      }
      current = current[key];
    }
    return current as T;
  }

  /**
   * 按点号路径设置配置值并持久化
   * @example set('sync.interval', 60000)
   */
  set(keyPath: string, value: unknown): void {
    const keys = keyPath.split('.');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let current: any = this.config;
    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (typeof current[key] !== 'object' || current[key] === null) {
        current[key] = {};
      }
      current = current[key];
    }
    current[keys[keys.length - 1]] = value;
    this.save();
  }

  /** 获取完整配置对象（深拷贝，防止外部修改） */
  getAll(): AppConfig {
    return JSON.parse(JSON.stringify(this.config));
  }

  /** 批量更新配置 */
  update(partial: Partial<AppConfig>): void {
    this.config = deepmerge(this.config, partial, {
      arrayMerge: (_dest, source) => source,
    }) as AppConfig;
    this.save();
  }
}
