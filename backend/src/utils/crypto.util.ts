import * as crypto from 'crypto';
import EthCrypto from 'eth-crypto';

export interface EncryptedPayload {
  iv: string;
  content: string;
  tag: string;
}

/**
 * Utility class for cryptographic operations related to Medical Records.
 * Uses AES-256-GCM for data encryption and ECIES (Eth-Crypto) for key sharing.
 */
export class CryptoUtil {
  private static readonly ALGORITHM = 'aes-256-gcm';

  /**
   * 1. Generates a random 32-byte (256-bit) AES key.
   * Returns the key as a hex string.
   */
  static generateSymmetricKey(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * 2. Encrypts data using AES-256-GCM.
   * Returns an object containing the IV, encrypted content, and authentication tag.
   */
  static encryptData(data: string, key: string): EncryptedPayload {
    const iv = crypto.randomBytes(12); // GCM standard IV size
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
   * Decrypts AES-GCM encrypted data.
   */
  static decryptData(payload: EncryptedPayload, key: string): string {
    const decipher = crypto.createDecipheriv(
      this.ALGORITHM,
      Buffer.from(key, 'hex'),
      Buffer.from(payload.iv, 'hex'),
    );

    decipher.setAuthTag(Buffer.from(payload.tag, 'hex'));

    let decrypted = decipher.update(payload.content, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  /**
   * 3. Encrypts the symmetric key for a recipient using their Ethereum Public Key.
   * Uses ECIES (Elliptic Curve Integrated Encryption Scheme).
   *
   * @param symmetricKey - The hex-encoded AES key.
   * @param recipientPublicKey - The recipient's de-compressed 64-byte public key hex string.
   * @returns A stringified JSON object containing the encrypted key.
   */
  static async encryptKeyForRecipient(
    symmetricKey: string,
    recipientPublicKey: string,
  ): Promise<string> {
    try {
      // Ensure the public key is in the correct format for EthCrypto
      // It should be a 128-character hex string (64 bytes)
      const cleanedPublicKey = recipientPublicKey.startsWith('0x')
        ? recipientPublicKey.substring(2)
        : recipientPublicKey;

      const encrypted = await EthCrypto.encryptWithPublicKey(
        cleanedPublicKey,
        symmetricKey,
      );

      // Returns a stringified version that can be stored or transmitted
      return EthCrypto.cipher.stringify(encrypted);
    } catch (error) {
      throw new Error(`Asymmetric encryption failed: ${error.message}`);
    }
  }

  /**
   * Decrypts the symmetric key using the recipient's Ethereum Private Key.
   */
  static async decryptKeyForRecipient(
    encryptedKeyString: string,
    privateKey: string,
  ): Promise<string> {
    try {
      const encryptedObject = EthCrypto.cipher.parse(encryptedKeyString);
      const decrypted = await EthCrypto.decryptWithPrivateKey(
        privateKey,
        encryptedObject,
      );
      return decrypted;
    } catch (error) {
      throw new Error(`Asymmetric decryption failed: ${error.message}`);
    }
  }
}
