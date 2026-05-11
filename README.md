# PPOT — Personal Platform One Transfer

> 轻量化、插件化的多设备数据统一同步托管系统

[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Fastify](https://img.shields.io/badge/Fastify-4.x-black?style=flat-square&logo=fastify)](https://fastify.dev/)
[![Vue](https://img.shields.io/badge/Vue-3.x-green?style=flat-square&logo=vue.js)](https://vuejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-Monorepo-orange?style=flat-square&logo=pnpm)](https://pnpm.io/)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)

---

## 项目简介

PPOT 是一个面向个人用户的数据同步托管 Demo，旨在展示如何用 **TypeScript Monorepo** 架构构建一套可扩展的数据同步系统。支持文件、文本、书签、笔记等多类型数据，通过插件化适配器对接不同数据源（文件系统、剪贴板等），并提供 AES-256-GCM 加密存储能力。

---

## 设计理念

| 原则           | 说明                                                                                                     |
| -------------- | -------------------------------------------------------------------------------------------------------- |
| **适配器模式** | `IStorageAdapter` / `ISourceAdapter` 接口解耦存储与数据来源，轻松扩展                                    |
| **事件驱动**   | `SyncEngine extends EventEmitter`，通过 `sync:start/progress/conflict/complete/error` 事件驱动整个同步流 |
| **加密优先**   | 本地存储默认 AES-256-GCM 加密，设备间通信使用 RSA-2048 交换密钥                                          |
| **接口解耦**   | `IVersionRepository` 定义在 `@ppot/types`，由 Server 层注入实现，避免跨包直接依赖                        |

---

## 架构总览

```
┌─────────────────────────────────────────────────────────────────┐
│                         PPOT Monorepo                           │
│                                                                 │
│   @ppot/web (Vue 3)          @ppot/server (Fastify)            │
│   ┌─────────────┐            ┌──────────────────────┐          │
│   │  Dashboard  │  HTTP/WS   │  REST API + WebSocket│          │
│   │  Devices    │◄──────────►│  Device / Auth       │          │
│   │  DataItems  │            │  Data / Sync Routes  │          │
│   │  Settings   │            └──────────┬───────────┘          │
│   └─────────────┘                       │                      │
│                                         ▼                      │
│   @ppot/sync-engine           @ppot/storage                    │
│   ┌──────────────────┐        ┌───────────────────┐            │
│   │  SyncEngine      │        │  SQLiteStorage    │            │
│   │  ConflictResolver│◄──────►│  LocalFileStorage │            │
│   │  VersionManager  │        └───────────────────┘            │
│   └──────────────────┘                                         │
│                                                                 │
│   @ppot/source                @ppot/core                       │
│   ┌──────────────────┐        ┌───────────────────┐            │
│   │  FileSource      │        │  DeviceManager    │            │
│   │  ClipboardSource │        │  AuthService      │            │
│   └──────────────────┘        │  ConfigManager    │            │
│                               └───────────────────┘            │
│                                                                 │
│   @ppot/types (共享类型/接口 — 零依赖)                          │
└─────────────────────────────────────────────────────────────────┘
```

---

## 包结构

| 包名                | 说明                             |
| ------------------- | -------------------------------- |
| `@ppot/types`       | 全局共享类型、接口定义（零依赖） |
| `@ppot/core`        | 设备管理、JWT 鉴权、配置管理     |
| `@ppot/sync-engine` | 同步引擎、冲突解决、版本管理     |
| `@ppot/storage`     | SQLite/本地文件存储适配器        |
| `@ppot/source`      | 数据源适配器（文件系统、剪贴板） |
| `@ppot/server`      | Fastify HTTP 服务端 + WebSocket  |
| `@ppot/web`         | Vue 3 + Element Plus 前端界面    |

---

## 快速开始

### 前置要求

- Node.js ≥ 18
- pnpm ≥ 8

### 安装依赖

```bash
git clone https://github.com/your-username/ppot-demo.git
cd ppot-demo
pnpm install
```

### 配置环境变量

```bash
cp .env.example packages/server/.env
# 编辑 packages/server/.env，至少设置 JWT_SECRET
```

### 启动开发服务器

```bash
# 同时启动前端和后端
pnpm dev

# 或单独启动
pnpm server:dev   # 后端 http://localhost:3000
pnpm web:dev      # 前端 http://localhost:5173
```

### 构建生产版本

```bash
pnpm build
```

---

## API 文档

### 设备管理

| 方法    | 路径                         | 描述         | 认证 |
| ------- | ---------------------------- | ------------ | ---- |
| `POST`  | `/api/devices/register`      | 注册新设备   | 无   |
| `GET`   | `/api/devices`               | 查询所有设备 | ✅   |
| `GET`   | `/api/devices/:id`           | 查询单设备   | ✅   |
| `PATCH` | `/api/devices/:id/heartbeat` | 更新心跳     | ✅   |

### 认证

| 方法   | 路径              | 描述               |
| ------ | ----------------- | ------------------ |
| `POST` | `/api/auth/login` | 设备登录，获取 JWT |

### 数据管理

| 方法     | 路径                     | 描述           | 认证 |
| -------- | ------------------------ | -------------- | ---- |
| `GET`    | `/api/data`              | 分页查询数据项 | ✅   |
| `POST`   | `/api/data`              | 创建数据项     | ✅   |
| `GET`    | `/api/data/:id`          | 查询单数据项   | ✅   |
| `PUT`    | `/api/data/:id`          | 更新数据项     | ✅   |
| `DELETE` | `/api/data/:id`          | 删除数据项     | ✅   |
| `GET`    | `/api/data/:id/versions` | 查询版本历史   | ✅   |

### 同步

| 方法   | 路径                              | 描述         | 认证 |
| ------ | --------------------------------- | ------------ | ---- |
| `POST` | `/api/sync/push`                  | 推送本地数据 | ✅   |
| `POST` | `/api/sync/pull`                  | 拉取远端数据 | ✅   |
| `GET`  | `/api/sync/tasks`                 | 查询同步任务 | ✅   |
| `GET`  | `/api/sync/conflicts`             | 查询冲突列表 | ✅   |
| `POST` | `/api/sync/conflicts/:id/resolve` | 解决冲突     | ✅   |

### WebSocket

- 连接：`ws://localhost:3000/ws`
- 认证消息：`{ "type": "auth", "payload": { "deviceId": "..." } }`
- 服务端推送事件：`sync:start | sync:progress | sync:conflict | sync:complete | sync:error`

---

## 扩展指南

### 添加新存储适配器

```typescript
import { BaseStorageAdapter } from '@ppot/storage';
import type { DataItem, DataItemFilter } from '@ppot/types';

export class MyStorageAdapter extends BaseStorageAdapter {
  async get(id: string): Promise<DataItem | null> {
    /* ... */
  }
  async put(item: DataItem): Promise<void> {
    /* ... */
  }
  async delete(id: string): Promise<void> {
    /* ... */
  }
  async list(filter?: DataItemFilter): Promise<DataItem[]> {
    /* ... */
  }
  async count(filter?: DataItemFilter): Promise<number> {
    /* ... */
  }
  async clear(): Promise<void> {
    /* ... */
  }
}
```

### 添加新数据源适配器

```typescript
import type { ISourceAdapter, DataItem, SourceReadOptions } from '@ppot/types';

export class MySourceAdapter implements ISourceAdapter {
  async read(options?: SourceReadOptions): Promise<DataItem[]> {
    /* ... */
  }
  async watch(callback: (items: DataItem[]) => void): Promise<() => void> {
    /* ... */
  }
}
```

---

## 技术栈

- **语言**：TypeScript 5.3（严格模式）
- **运行时**：Node.js 18+（CommonJS 模块）
- **包管理**：pnpm Workspaces
- **后端**：Fastify 4.x + better-sqlite3
- **前端**：Vue 3 + Vite 5 + Element Plus + Pinia
- **加密**：Node.js crypto（AES-256-GCM + RSA-2048）
- **通信**：JWT（HS256）+ WebSocket

---

## License

MIT © 2024 PPOT Contributors
