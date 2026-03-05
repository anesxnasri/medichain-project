import EthCrypto from 'eth-crypto';
import axios from 'axios';

/**
 * RecordManager: Handles Client-Side Encryption (CSE) using AES-256-GCM
 * and ECIES for key sharing. Matches the logic in backend/src/utils/crypto.util.ts.
 */

/**
 * Helper: Converts Hex string to Uint8Array
 */
const hexToUint8Array = (hex) => {
    const cleanHex = hex.startsWith('0x') ? hex.substring(2) : hex;
    const match = cleanHex.match(/.{1,2}/g);
    return new Uint8Array(match ? match.map(byte => parseInt(byte, 16)) : []);
};

/**
 * Helper: Converts Uint8Array to Hex string
 */
const uint8ArrayToHex = (arr) => {
    return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
};

/**
 * 1. AES-256-GCM Encryption (Web Crypto API)
 */
export const encryptDataGCM = async (data, hexKey) => {
    const encoder = new TextEncoder();
    const encodedData = encoder.encode(JSON.stringify(data));
    const keyBuffer = hexToUint8Array(hexKey);

    const cryptoKey = await window.crypto.subtle.importKey(
        'raw',
        keyBuffer,
        'AES-GCM',
        false,
        ['encrypt']
    );

    const iv = window.crypto.getRandomValues(new Uint8Array(12)); // GCM standard IV
    const encryptedBuffer = await window.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        cryptoKey,
        encodedData
    );

    // SubtleCrypto appends the Auth Tag to the end of the ciphertext buffer
    const fullBuffer = new Uint8Array(encryptedBuffer);
    const tagLength = 16;
    const content = fullBuffer.slice(0, fullBuffer.byteLength - tagLength);
    const tag = fullBuffer.slice(fullBuffer.byteLength - tagLength);

    return {
        iv: uint8ArrayToHex(iv),
        content: btoa(String.fromCharCode(...content)),
        tag: uint8ArrayToHex(tag)
    };
};

/**
 * 2. AES-256-GCM Decryption (Web Crypto API)
 */
export const decryptDataGCM = async (payload, hexKey) => {
    const keyBuffer = hexToUint8Array(hexKey);
    const iv = hexToUint8Array(payload.iv);
    const tag = hexToUint8Array(payload.tag);

    // Web Crypto expects the tag to be appended to the ciphertext
    const contentTypedArray = Buffer.from(payload.content, 'base64');
    const fullEncrypted = new Uint8Array(contentTypedArray.length + tag.length);
    fullEncrypted.set(contentTypedArray);
    fullEncrypted.set(tag, contentTypedArray.length);

    const cryptoKey = await window.crypto.subtle.importKey(
        'raw',
        keyBuffer,
        'AES-GCM',
        false,
        ['decrypt']
    );

    const decryptedBuffer = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        cryptoKey,
        fullEncrypted
    );

    return JSON.parse(new TextDecoder().decode(decryptedBuffer));
};

/**
 * 3. Key Wrapping / Unwrapping (ECIES)
 */
export const wrapKey = async (hexKey, publicKey) => {
    if (!publicKey || typeof publicKey !== 'string') {
        throw new Error("wrapKey failed: publicKey is missing or not a string.");
    }
    const cleanPK = publicKey.startsWith('0x') ? publicKey.substring(2) : publicKey;
    const encrypted = await EthCrypto.encryptWithPublicKey(cleanPK, hexKey);
    return EthCrypto.cipher.stringify(encrypted);
};

export const unwrapKey = async (encryptedKeyStr, privateKey) => {
    if (!privateKey || typeof privateKey !== 'string') {
        throw new Error("unwrapKey failed: privateKey is missing or not a string.");
    }
    const cleanSK = privateKey.startsWith('0x') ? privateKey.substring(2) : privateKey;
    return await EthCrypto.decryptWithPrivateKey(cleanSK, EthCrypto.cipher.parse(encryptedKeyStr));
};

/**
 * 4. Main Export: Decrypt Record
 * Signature: decryptRecord(fullIpfsResponse, userPrivateKey)
 */
export const decryptRecord = async (ipfsEnvelope, privateKey) => {
    try {
        console.log("[RecordManager] Decrypting record envelope...");
        console.log("Decrypting with key:", privateKey ? "Key Present (Hidden)" : "MISSING KEY ❌");
        console.log("Envelope Keys:", ipfsEnvelope?.accessKeys);

        // Debug: derive public key from the provided private key so we can compare
        try {
            const cleanPK = privateKey.startsWith('0x') ? privateKey.substring(2) : privateKey;
            const derivedPub = EthCrypto.publicKeyByPrivateKey('0x' + cleanPK);
            console.log("[RecordManager] Derived public key from provided private key:", derivedPub.substring(0, 40) + "...");
        } catch (e) {
            console.warn("[RecordManager] Could not derive public key from private key:", e.message);
        }

        // A. Extract Encrypted Data and Keys
        const { encryptedData, accessKeys } = ipfsEnvelope;

        // B. Identify which key used (Patient or Doctor)
        // In the envelope we saved it as accessKeys: { patient, doctor }
        // We try to find the one available for the current user's role/address.
        // For simplicity, we check if accessKeys is an object or array.
        let targetEncryptedKey = null;
        if (accessKeys.patient) {
            // If the user is the patient, they will use accessKeys.patient
            // We can't know for sure here which one to use without the role context, 
            // but usually we can try-catch or look for a specific user ID.
            // For now, we take from the envelope (the user will pass the correct key if they have access)
            // If the user provides the private key, we assume they are one of the recipients.
            targetEncryptedKey = accessKeys.patient; // Default attempt
        }

        // C. Unwrap the session key
        // Note: If patient key fails, and doctor key exists, we could try that too.
        let sessionKey;
        try {
            sessionKey = await unwrapKey(accessKeys.patient, privateKey);
        } catch (e) {
            console.warn("Patient key unwrap failed, trying doctor key...");
            sessionKey = await unwrapKey(accessKeys.doctor, privateKey);
        }

        // D. Decrypt clinical findings
        const clinicalData = await decryptDataGCM(encryptedData, sessionKey);

        return clinicalData;
    } catch (error) {
        console.error("[RecordManager] Decryption failed:", error);
        throw new Error("Access Denied: Could not decrypt record with the provided key.");
    }
};

/**
 * Helper: Upload any file/blob directly to Pinata
 * @param {Blob|Object|null} data - The data to upload (Blob, Object, or null)
 * @param {string} jwt - Pinata JWT token
 * @returns {string|null} IPFS CID or null if no data provided
 */
export const uploadToPinata = async (data, jwt) => {
    // Defensive: if no data provided, skip gracefully
    if (!data) {
        console.warn("[IPFS] No file provided, skipping upload");
        return null;
    }

    if (!jwt) {
        throw new Error("IPFS Upload Failed: Missing Pinata JWT token. Check your .env configuration.");
    }

    try {
        const formData = new FormData();

        // Safely determine the content type
        let blob;
        if (data instanceof Blob) {
            // Verify the Blob has content
            if (data.size === 0) {
                console.warn("[IPFS] Empty Blob provided, skipping upload");
                return null;
            }
            blob = data;
        } else if (typeof data === 'object') {
            const jsonStr = JSON.stringify(data);
            if (!jsonStr || jsonStr === '{}') {
                console.warn("[IPFS] Empty object provided, skipping upload");
                return null;
            }
            blob = new Blob([jsonStr], { type: 'application/json' });
        } else {
            throw new Error("IPFS Upload Failed: Invalid data type (expected Blob or Object)");
        }

        formData.append('file', blob, `record_${Date.now()}.json`);

        const res = await axios.post("https://api.pinata.cloud/pinning/pinFileToIPFS", formData, {
            headers: {
                'Authorization': `Bearer ${jwt}`,
            },
            maxContentLength: Infinity,
            maxBodyLength: Infinity,
        });

        if (res.status === 200 && res.data?.IpfsHash) {
            console.log("[IPFS] Upload success. CID:", res.data.IpfsHash);
            return res.data.IpfsHash;
        }

        throw new Error("IPFS Upload Failed: No Hash returned from Pinata");
    } catch (err) {
        console.error("[IPFS] Upload Error:", err.response?.data || err.message);
        throw new Error("IPFS Upload Failed: " + (err.response?.data?.error?.details || err.message));
    }
};

/**
 * Orchestrator: Encrypt and Upload
 */
export const uploadSecureRecord = async ({
    data,
    patientPublicKey,
    doctorPublicKey,
    pinataJwt
}) => {
    // Early validation: ensure all required inputs are present
    if (!data) {
        console.warn("[RecordManager] No data provided, skipping upload");
        return null;
    }
    if (!patientPublicKey || !doctorPublicKey) {
        throw new Error("Encryption failed: Missing patient or doctor public key.");
    }
    if (!pinataJwt) {
        throw new Error("Upload failed: Missing Pinata JWT. Check your VITE_PINATA_JWT environment variable.");
    }

    try {
        const sessionKey = uint8ArrayToHex(window.crypto.getRandomValues(new Uint8Array(32)));

        const encryptedPayload = await encryptDataGCM(data, sessionKey);
        const patientEncryptedKey = await wrapKey(sessionKey, patientPublicKey);
        const doctorEncryptedKey = await wrapKey(sessionKey, doctorPublicKey);

        const ipfsPackage = {
            encryptedData: encryptedPayload,
            accessKeys: {
                patient: patientEncryptedKey,
                doctor: doctorEncryptedKey
            },
            metadata: {
                version: "2.0",
                algorithm: "AES-256-GCM + ECIES",
                timestamp: new Date().toISOString()
            }
        };

        const ipfsCid = await uploadToPinata(ipfsPackage, pinataJwt);

        return {
            ipfsCid: ipfsCid,
            encryptionHash: `sha256:${uint8ArrayToHex(new Uint8Array(await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(encryptedPayload.content))))}`,
            keys: [
                { userId: "PATIENT", encryptedKey: patientEncryptedKey },
                { userId: "DOCTOR", encryptedKey: doctorEncryptedKey }
            ]
        };
    } catch (e) {
        throw new Error("Encryption/Upload failed: " + e.message);
    }
};
