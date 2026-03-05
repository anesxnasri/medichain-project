import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const api = axios.create({
    baseURL: API_URL,
    withCredentials: true,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Helper to serialize Buffer-like objects to Hex strings
const serializeBuffers = (obj) => {
    if (obj === null || typeof obj !== 'object') {
        return obj;
    }
    if (Array.isArray(obj)) {
        return obj.map(serializeBuffers);
    }
    // Detect Buffer-like structure: { type: 'Buffer', data: [...] }
    if (obj.type === 'Buffer' && Array.isArray(obj.data)) {
        return '0x' + obj.data.map(b => b.toString(16).padStart(2, '0')).join('');
    }

    const newObj = {};
    Object.keys(obj).forEach(key => {
        newObj[key] = serializeBuffers(obj[key]);
    });
    return newObj;
};

// ─── Public endpoints that do NOT require wallet_address ───
const PUBLIC_ENDPOINTS = [
    '/auth/validate-session',
    '/auth/register-pending',
    '/auth/claim-credentials',
];

const isPublicEndpoint = (url) => {
    if (!url) return false;
    return PUBLIC_ENDPOINTS.some(ep => url.includes(ep));
};

// ─── Request Interceptor: Hard Block on missing wallet ───
api.interceptors.request.use(
    (config) => {
        // Serialize body if present
        if (config.data) {
            config.data = serializeBuffers(config.data);
        }

        const token = localStorage.getItem('token');
        const walletAddress = localStorage.getItem('wallet_address') || localStorage.getItem('walletAddress');

        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }

        if (walletAddress) {
            config.headers['x-wallet-address'] = walletAddress;
        }

        // ── STRICT GUARD: Block non-public requests without wallet ──
        if (!isPublicEndpoint(config.url) && !walletAddress) {
            console.error(`🚫 [API Guard] Request BLOCKED → ${config.method?.toUpperCase()} ${config.url} — No wallet_address in localStorage`);
            // Cancel the request by returning a rejected promise
            const cancelError = new axios.Cancel(
                `Request aborted: wallet_address missing in localStorage for ${config.url}`
            );
            throw cancelError;
        }

        return config;
    },
    (error) => Promise.reject(error)
);

// Manually set wallet header (used for immediate login/provider updates)
export const setWalletHeader = (walletAddress) => {
    if (walletAddress) {
        api.defaults.headers.common['x-wallet-address'] = walletAddress;
        localStorage.setItem('wallet_address', walletAddress);
        localStorage.setItem('walletAddress', walletAddress); // legacy compat
    }
};

// Response interceptor — log errors in dev
api.interceptors.response.use(
    (response) => response,
    (error) => {
        // Don't log cancelled requests as errors
        if (axios.isCancel(error)) {
            console.warn('[API Guard]', error.message);
            return Promise.reject(error);
        }
        console.error('[API Error]', error.response?.status, error.response?.data?.message || error.message);
        return Promise.reject(error);
    }
);

export const getPatientRecords = async (patientIdHash) => {
    try {
        const response = await api.get(`/records/patient/${patientIdHash}`);
        return response.data;
    } catch (error) {
        console.error('Error fetching patient records:', error);
        throw error;
    }
};

export const getDoctorProfile = async (walletAddress) => {
    try {
        const response = await api.get(`/doctors/${walletAddress}`);
        return response.data;
    } catch (error) {
        console.error('Error fetching doctor profile:', error);
        throw error;
    }
};

export const getHospitalStats = async (adminWallet) => {
    try {
        const response = await api.get(`/hospitals/stats/${adminWallet}`);
        return response.data;
    } catch (error) {
        console.error('Error fetching hospital stats:', error);
        throw error;
    }
};

export const registerPending = async (idHash, fullName, encryptedPrivateKey) => {
    try {
        const response = await api.post('/auth/register-pending', {
            idHash,
            fullName,
            encryptedPrivateKey,
        });
        return response.data;
    } catch (error) {
        console.error('Error registering pending patient in backend:', error);
        throw error;
    }
};

export const getPendingCredentials = async (idHash) => {
    try {
        const response = await api.get(`/auth/claim-credentials/${idHash}`);
        return response.data;
    } catch (error) {
        console.error('Error fetching pending credentials:', error);
        throw error;
    }
};

export const getMyAppointments = async (status) => {
    try {
        const response = await api.get('/appointments/my-appointments', {
            params: { status }
        });
        return response.data;
    } catch (error) {
        console.error('Error fetching appointments:', error);
        throw error;
    }
};

export default api;
