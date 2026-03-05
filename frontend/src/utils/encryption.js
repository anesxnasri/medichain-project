import EthCrypto from 'eth-crypto';
import CryptoJS from 'crypto-js';

/**
 * Generates a random 32-byte AES key (hex string)
 */
export const generateAESKey = () => {
    return CryptoJS.lib.WordArray.random(32).toString();
};

/**
 * Encrypts data using AES-256
 * Returns an object containing the encrypted content and iv
 */
export const encryptWithAES = (data, aesKey) => {
    const iv = CryptoJS.lib.WordArray.random(16);
    const encrypted = CryptoJS.AES.encrypt(data, CryptoJS.enc.Hex.parse(aesKey), {
        iv: iv,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
    });

    return {
        iv: iv.toString(),
        content: encrypted.toString(),
    };
};

/**
 * Decrypts data using AES-256
 */
export const decryptWithAES = (encryptedData, aesKey) => {
    const decrypted = CryptoJS.AES.decrypt(encryptedData.content, CryptoJS.enc.Hex.parse(aesKey), {
        iv: CryptoJS.enc.Hex.parse(encryptedData.iv),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
    });

    return decrypted.toString(CryptoJS.enc.Utf8);
};

/**
 * Encrypts the AES key using the recipient's Ethereum Public Key (ECIES)
 * @param {string} aesKey - The AES key to encrypt
 * @param {string} userPublicKey - The user's public key
 * @returns {Promise<string>} Stringified encrypted object
 */
export const encryptKeyForUser = async (aesKey, userPublicKey) => {
    // Ensure public key starts with 0x if required by eth-crypto, 
    // though usually eth-crypto handles various formats.
    const encrypted = await EthCrypto.encryptWithPublicKey(
        userPublicKey.replace('0x', ''), // eth-crypto often expects no 0x prefix for pk
        aesKey
    );
    return JSON.stringify(encrypted);
};

/**
 * Decrypts the AES key using the user's Private Key
 * @param {string} encryptedKeyStr - Stringified encrypted object
 * @param {string} privateKey - The user's private key (hex)
 * @returns {Promise<string>} The decrypted AES key
 */
export const decryptKeyWithUser = async (encryptedKeyStr, privateKey) => {
    const parsedKeyObject = JSON.parse(encryptedKeyStr);
    const decrypted = await EthCrypto.decryptWithPrivateKey(
        privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`,
        parsedKeyObject
    );
    return decrypted;
};
/**
 * Generates a new Ethereum identity (public/private key pair)
 */
export const createIdentity = () => {
    return EthCrypto.createIdentity();
};
