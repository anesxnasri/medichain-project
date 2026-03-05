import * as crypto from 'crypto';
import EthCrypto from 'eth-crypto';

export interface EncryptedData {
  iv: string;
  content: string;
  tag: string;
}

export class EncryptionUtils {
  private static readonly ALGORITHM = 'aes-256-gcm';

  /**
   * Generates a random 32-byte AES key
   */
  static generateAESKey(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Encrypts a string using AES-256-GCM
   */
  static encryptWithAES(data: string, key: string): EncryptedData {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(
      this.ALGORITHM,
      Buffer.from(key, 'hex'),
      iv,
    );

    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const tag = cipher.getAuthTag().toString('hex');

    return {
      iv: iv.toString('hex'),
      content: encrypted,
      tag: tag,
    };
  }

  /**
   * Decrypts a string using AES-256-GCM
   */
  static decryptWithAES(encryptedData: EncryptedData, key: string): string {
    const decipher = crypto.createDecipheriv(
      this.ALGORITHM,
      Buffer.from(key, 'hex'),
      Buffer.from(encryptedData.iv, 'hex'),
    );

    decipher.setAuthTag(Buffer.from(encryptedData.tag, 'hex'));

    let decrypted = decipher.update(encryptedData.content, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  /**
   * Encrypts the AES key using the recipient's Ethereum Public Key (ECIES)
   */
  static async encryptAESKeyWithPublicKey(
    aesKey: string,
    publicKey: string,
  ): Promise<string> {
    const encrypted = await EthCrypto.encryptWithPublicKey(publicKey, aesKey);
    return EthCrypto.cipher.stringify(encrypted);
  }

  /**
   * Decrypts the AES key using the recipient's Ethereum Private Key (ECIES)
   */
  static async decryptAESKeyWithPrivateKey(
    encryptedAESKey: string,
    privateKey: string,
  ): Promise<string> {
    const encryptedObject = EthCrypto.cipher.parse(encryptedAESKey);
    const decrypted = await EthCrypto.decryptWithPrivateKey(
      privateKey,
      encryptedObject,
    );
    return decrypted;
  }
}
