import jwt from 'jsonwebtoken';

/** JWT Payload 结构 */
export interface JwtPayload {
  deviceId: string;
  iat: number;
  exp: number;
}

/**
 * AuthService - JWT 签发与验证服务
 *
 * 设计思路：
 * - 每台注册设备登录后获得 JWT，后续所有 API 请求携带此令牌
 * - 密钥从环境变量 JWT_SECRET 读取，默认值仅用于开发环境
 * - 令牌有效期 24 小时，过期需重新登录
 * - 使用 HMAC-SHA256 签名算法（HS256）
 */
export class AuthService {
  private readonly secret: string;
  private readonly expiresIn: string;

  constructor(secret?: string, expiresIn = '24h') {
    // 生产环境应通过环境变量注入强密钥
    this.secret = secret || process.env.JWT_SECRET || 'ppot-dev-secret';
    this.expiresIn = expiresIn;
  }

  /**
   * 为设备签发 JWT
   * @param deviceId - 设备 UUID
   * @returns JWT 字符串
   */
  signToken(deviceId: string): string {
    return jwt.sign({ deviceId }, this.secret, {
      expiresIn: this.expiresIn,
      algorithm: 'HS256',
    });
  }

  /**
   * 验证并解析 JWT
   * @param token - JWT 字符串
   * @throws 令牌无效或过期时抛出 JsonWebTokenError / TokenExpiredError
   */
  verifyToken(token: string): JwtPayload {
    return jwt.verify(token, this.secret, { algorithms: ['HS256'] }) as JwtPayload;
  }

  /**
   * 从 Authorization Header 中提取 Bearer Token
   * @param authHeader - "Bearer <token>" 格式的头部值
   */
  extractBearerToken(authHeader?: string): string | null {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    return authHeader.substring(7);
  }
}

// 导出单例（使用环境变量配置）
export const authService = new AuthService();
