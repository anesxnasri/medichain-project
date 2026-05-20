/**
 * Unified Encryption System: AES-256-GCM
 */

/**
 * Helper: Convert Uint8Array to Hex string
 */
export const uint8ArrayToHex = (arr) => {
    return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
};

/**
 * Helper: Convert Hex string to Uint8Array
 */
export const hexToUint8Array = (hex) => {
    const cleanHex = hex.startsWith('0x') ? hex.substring(2) : hex;
    const match = cleanHex.match(/.{1,2}/g);
    return new Uint8Array(match ? match.map(byte => parseInt(byte, 16)) : []);
};

let cachedPatientKey = null;

export const getLegacyKey = () => {
    return localStorage.getItem('medichain_master_key');
};

export const fetchPatientMasterKey = async (patientProfileId) => {
    if (cachedPatientKey && cachedPatientKey.patientProfileId === patientProfileId) {
        return cachedPatientKey.key;
    }

    try {
        const { default: api } = await import('./api');

        console.log('[ENCRYPTION TRACE]', JSON.stringify({
            patientProfileId,
            routeUsed: '/auth/patient-profiles/:patientProfileId/master-key',
            success: null,
            fallbackUsed: false,
        }));

        // FIX 2: Primary — use canonical patient-profile endpoint
        let keyHex = null;
        try {
            const res = await api.get(`/auth/patient-profiles/${patientProfileId}/master-key`);
            keyHex = res.data?.masterKey || res.data?.publicKey;
            console.log('[ENCRYPTION TRACE]', JSON.stringify({
                patientProfileId,
                routeUsed: '/auth/patient-profiles/:patientProfileId/master-key',
                success: !!keyHex,
                fallbackUsed: false,
            }));
        } catch (masterKeyErr) {
            // FIX 2: Fallback — try canonical public-key route before legacy users route
            console.warn("[RecordManager] canonical master-key failed, trying canonical public-key route", masterKeyErr?.message);
            console.log('[ENCRYPTION TRACE]', JSON.stringify({
                patientProfileId,
                routeUsed: '/auth/patient-profiles/:patientProfileId/master-key',
                success: false,
                fallbackUsed: true,
            }));
            try {
                const res2 = await api.get(`/auth/patient-profiles/${patientProfileId}/public-key`);
                keyHex = res2.data?.publicKey;
                console.log('[ENCRYPTION TRACE]', JSON.stringify({
                    patientProfileId,
                    routeUsed: '/auth/patient-profiles/:patientProfileId/public-key',
                    success: !!keyHex,
                    fallbackUsed: true,
                }));
            } catch (publicKeyErr) {
                console.warn("[RecordManager] canonical public-key failed, falling back to legacy /users route", publicKeyErr?.message);
                const res3 = await api.get(`/auth/users/${patientProfileId}/public-key`);
                keyHex = res3.data?.publicKey;
                console.log('[ENCRYPTION TRACE]', JSON.stringify({
                    patientProfileId,
                    routeUsed: '/auth/users/:patientProfileId/public-key',
                    success: !!keyHex,
                    fallbackUsed: true,
                }));
            }
        }

        if (!keyHex) {
            throw new Error("Patient has not generated their master key yet.");
        }

        cachedPatientKey = { patientProfileId, key: keyHex };
        return keyHex;
    } catch (err) {
        console.error("[RecordManager] Failed to fetch patient master key:", err);
        throw new Error("Could not retrieve patient master key.");
    }
};

export const fetchOrGenerateMyMasterKey = async () => {
    try {
        const { default: api } = await import('./api');
        const res = await api.get('/auth/me');
        // FIX 2: Prefer masterKey (canonical), fallback to publicKey (legacy)
        let keyHex = res.data?.masterKey || res.data?.publicKey;

        if (!keyHex) {
            const keyBuffer = window.crypto.getRandomValues(new Uint8Array(32));
            keyHex = uint8ArrayToHex(keyBuffer);
            // FIX 2: Persist via /auth/public-key which now writes to both masterKey + publicKey
            await api.patch('/auth/public-key', { publicKey: keyHex });
        }
        return keyHex;
    } catch (err) {
        throw new Error("Failed to authenticate or fetch personal master key");
    }
};

const importAESKey = async (keyHex) => {
    const keyBytes = hexToUint8Array(keyHex);
    return await window.crypto.subtle.importKey(
        'raw',
        keyBytes,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
    );
};

/**
 * AES-256-GCM Encryption
 */
export const encryptDataAESGCM = async (data, keyHex) => {
    const cryptoKey = await importAESKey(keyHex);
    const encoder = new TextEncoder();
    const encodedData = encoder.encode(JSON.stringify(data));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));

    const encryptedBuffer = await window.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        cryptoKey,
        encodedData
    );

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
 * AES-256-GCM Decryption
 */
export const decryptDataAESGCM = async (payload, keyHex) => {
    const cryptoKey = await importAESKey(keyHex);
    const iv = hexToUint8Array(payload.iv);
    const tag = hexToUint8Array(payload.tag);

    const binaryContent = atob(payload.content);
    const contentArray = new Uint8Array(binaryContent.length);
    for (let i = 0; i < binaryContent.length; i++) {
        contentArray[i] = binaryContent.charCodeAt(i);
    }

    const fullEncrypted = new Uint8Array(contentArray.length + tag.length);
    fullEncrypted.set(contentArray);
    fullEncrypted.set(tag, contentArray.length);

    const decryptedBuffer = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        cryptoKey,
        fullEncrypted
    );

    return JSON.parse(new TextDecoder().decode(decryptedBuffer));
};

/**
 * IPFS Upload Utility
 */
export const uploadToPinata = async (data, jwt) => {
    if (!data || !jwt) return null;

    try {
        const jsonStr = JSON.stringify(data);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const formData = new FormData();
        formData.append('file', blob, `record_${Date.now()}.json`);

        const res = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${jwt}` },
            body: formData
        });

        const result = await res.json();
        return result.IpfsHash;
    } catch (err) {
        console.error("[IPFS] Upload Error:", err);
        throw new Error("IPFS Upload Failed");
    }
};

/**
 * Orchestrator: Encrypt and Upload using unified system
 * FIX 3: Now returns { ipfsCid, encryptionHash, keys } so RecordAccess gets populated.
 */
export const uploadSecureRecord = async (props) => {
    const { data, pinataJwt, targetPatientProfileId, targetPatientId } = props;
    if (!data || !pinataJwt) {
        throw new Error("Missing required parameters for secure upload.");
    }

    const patientProfileId = targetPatientProfileId || targetPatientId;

    try {
        const keyHex = patientProfileId
            ? await fetchPatientMasterKey(patientProfileId)
            : await fetchOrGenerateMyMasterKey();

        const encryptedPayload = await encryptDataAESGCM(data, keyHex);

        const ipfsPackage = {
            encryptedData: encryptedPayload,
            cryptoMetadata: {
                algorithm: "AES-256-GCM",
                version: "3.0",
                patientProfileId: patientProfileId,
                patientId: targetPatientId || patientProfileId // Legacy fallback
            },
            timestamp: new Date().toISOString()
        };

        const ipfsCid = await uploadToPinata(ipfsPackage, pinataJwt);

        const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(encryptedPayload.content));

        // FIX 3: Return keys array so ConsultationPage can pass it to the backend
        // The encryptedKey here is the raw keyHex — in a full PKI system this would
        // be wrapped with the patient's public key; for now it's the master key itself.
        return {
            ipfsCid: ipfsCid,
            encryptionHash: `sha256:${uint8ArrayToHex(new Uint8Array(digest))}`,
            keys: [
                {
                    userId: patientProfileId || 'SELF', // will be resolved by caller
                    encryptedKey: keyHex               // AES master key (plaintext for symmetric model)
                }
            ]
        };
    } catch (e) {
        throw new Error("Encryption/Upload failed: " + e.message);
    }
};

/**
 * Main Export: Decrypt Record
 */
export const decryptRecord = async (ipfsEnvelope, targetPatientProfileId = null) => {
    try {
        const { encryptedData, cryptoMetadata } = ipfsEnvelope;

        if (cryptoMetadata && cryptoMetadata.derivation === "PBKDF2-SHA256") {
            console.warn("Legacy encrypted record requested. Key derivation is no longer supported.");
            return {
                diagnosis: "LEGACY RECORD",
                notes: "This is a legacy record encrypted with PBKDF2 which is no longer supported."
            };
        }

        // Target patient ID extraction: prefer explicit profile ID, then envelope metadata
        const patientProfileId = targetPatientProfileId || (cryptoMetadata && (cryptoMetadata.patientProfileId || cryptoMetadata.patientId));

        let dbKey = null;
        try {
            // New Mode: Try patientMasterKey from database
            dbKey = patientProfileId
                ? await fetchPatientMasterKey(patientProfileId)
                : await fetchOrGenerateMyMasterKey();
        } catch (strongKeyError) {
            console.warn("[RecordManager] DB key unavailable:", strongKeyError);
        }

        if (dbKey) {
            return await decryptDataAESGCM(encryptedData, dbKey);
        }

        console.warn("[RecordManager] Master key missing, attempting legacy fallback...");
        const legacyKey = getLegacyKey();
        if (legacyKey) {
            try {
                return await decryptDataAESGCM(encryptedData, legacyKey);
            } catch (legacyError) { }
        }

        throw new Error("Access Denied: Record incompatible or keys missing.");
    } catch (error) {
        console.error("[RecordManager] Decryption failed:", error);
        throw new Error("Access Denied: Incorrect key or corrupted data.");
    }
};
