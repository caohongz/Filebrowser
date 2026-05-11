import crypto from 'crypto';
import type { Device } from '@ppot/types';

/**
 * DeviceManager - 设备生命周期管理
 *
 * 设计思路：
 * - 设备 ID 使用 crypto.randomUUID() 生成，保证全局唯一
 * - 设备拥有 RSA-2048 密钥对：公钥注册到服务端，私钥留存本地
 * - 公钥用于加密密钥协商，确保设备间通信安全
 * - DeviceManager 仅负责对象创建，持久化由调用方（Server）负责
 */
export class DeviceManager {
  /**
   * 生成 RSA-2048 密钥对
   * 公钥以 SPKI 格式（PEM）存储，私钥以 PKCS8 格式（PEM）存储
   */
  generateKeyPair(): { publicKey: string; privateKey: string } {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem',
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem',
      },
    });
    return { publicKey, privateKey };
  }

  /**
   * 创建新设备对象
   * 注意：此方法不持久化，调用方需自行保存到数据库
   */
  createDevice(data: {
    name: string;
    platform: string;
    userAgent: string;
    publicKey: string;
  }): Device {
    const now = new Date().toISOString();
    return {
      id: crypto.randomUUID(),
      name: data.name,
      platform: data.platform,
      userAgent: data.userAgent,
      publicKey: data.publicKey,
      registeredAt: now,
      lastSeenAt: now,
      isOnline: true,
    };
  }

  /**
   * 生成设备指纹（基于平台和 UA 的确定性哈希）
   * 可用于判断同一物理设备是否重复注册
   */
  generateFingerprint(platform: string, userAgent: string): string {
    return crypto
      .createHash('sha256')
      .update(`${platform}:${userAgent}`)
      .digest('hex')
      .substring(0, 16);
  }

  /**
   * 使用设备公钥加密数据（用于密钥协商）
   * @param publicKeyPem - PEM 格式公钥
   * @param data - 待加密数据
   */
  encryptWithPublicKey(publicKeyPem: string, data: string): string {
    const encrypted = crypto.publicEncrypt(
      {
        key: publicKeyPem,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      },
      Buffer.from(data, 'utf8'),
    );
    return encrypted.toString('base64');
  }

  /**
   * 使用设备私钥解密数据
   * @param privateKeyPem - PEM 格式私钥
   * @param encryptedData - base64 编码的加密数据
   */
  decryptWithPrivateKey(privateKeyPem: string, encryptedData: string): string {
    const decrypted = crypto.privateDecrypt(
      {
        key: privateKeyPem,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      },
      Buffer.from(encryptedData, 'base64'),
    );
    return decrypted.toString('utf8');
  }
}

// 导出单例
export const deviceManager = new DeviceManager();
