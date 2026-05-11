/**
 * @ppot/core - PPOT 核心模块入口
 * 导出设备管理、认证服务和配置管理功能
 */

export { DeviceManager, deviceManager } from './device/DeviceManager';
export { AuthService, authService } from './auth/AuthService';
export type { JwtPayload } from './auth/AuthService';
export { ConfigManager } from './config/ConfigManager';
export type { AppConfig } from './config/ConfigManager';
