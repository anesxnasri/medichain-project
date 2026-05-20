import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import {
    useWeb3Auth as useOfficialWeb3Auth,
    useWeb3AuthConnect,
    useWeb3AuthDisconnect,
    useWeb3AuthUser
} from "@web3auth/modal/react";
import { ethers } from 'ethers';
import api from '../utils/api';
import { ROLES } from '../utils/constants';
import { normalizeUser } from '../shared/constants/roles';
import { useNavigate, useLocation } from 'react-router-dom';

import { useBlockchainOperation } from '../hooks/useBlockchainOperation';
import BlockchainLoader from '../components/ui/BlockchainLoader';

const Web3AuthContext = createContext();
export const useWeb3Auth = () => useContext(Web3AuthContext);

// ─── RPC helpers ───
const rpc = {
    getAccounts: async (provider) => {
        const accounts = await provider.request({ method: "eth_accounts" });
        if (!accounts || accounts.length === 0) throw new Error("No accounts returned");
        return accounts[0];
    }
};

/**
 * AUTH STATE MACHINE
 * initializing → ready → connecting → syncing → authenticated / error
 */

export const Web3AuthProvider = ({ children }) => {
    const { web3auth, provider, status } = useOfficialWeb3Auth();
    const { connect } = useWeb3AuthConnect();
    const { disconnect: officialLogout } = useWeb3AuthDisconnect();
    const { getUserInfo } = useWeb3AuthUser();
    const navigate = useNavigate();
    const location = useLocation();

    const [authState, setAuthState] = useState('initializing');
    const [user, setUser] = useState(null);
    const [address, setAddress] = useState(null);
    const [authError, setAuthError] = useState(null);
    const [loadingStage, setLoadingStage] = useState('Initializing...');

    const hasSyncedRef = useRef(false);
    const initLoggedRef = useRef(false);

    const loginOp = useBlockchainOperation({
        steps: ["Authenticating...", "Verifying...", "Loading profile..."],
        operationLabel: "Secure Login"
    });

    const setStage = useCallback((text) => {
        console.log("[Auth Stage]", text);
        setLoadingStage(text);
    }, []);

    // ─── Core Sync ───
    const performAppSync = useCallback(async (activeProvider, activeWeb3Auth) => {
        setStage("Extracting wallet...");

        const adapter = activeWeb3Auth?.connectedAdapterName;
        console.log("[Auth] Connected via adapter:", adapter);

        const [info, account] = await Promise.all([
            getUserInfo(),
            rpc.getAccounts(activeProvider),
        ]);

        setAddress(account);
        localStorage.setItem('wallet_address', account);

        // Validate session
        setStage("Validating session...");
        try {
            const res = await api.post('/auth/validate-session', {
                email: info?.email,
                walletAddress: account
            });

            if (res.data?.token) {
                localStorage.setItem('token', res.data.token);
                api.defaults.headers.common['Authorization'] = `Bearer ${res.data.token}`;
                console.log('[JWT RECEIVED] Token stored successfully');
            }
        } catch { }

        // Fetch profile
        setStage("Fetching profile...");
        const profile = await api.get('/auth/me').then(r => r.data).catch(() => null);

        // Fetch Relayer Info
        let relayerInfo = null;
        try {
            const relRes = await api.get('/relayer/my-relayer');
            relayerInfo = relRes.data;
            console.log("[Auth] Associated Relayer:", relayerInfo.relayerAddress);
        } catch (e) {
            console.warn("[Auth] Failed to fetch relayer info:", e.message);
        }

        const normalizedProfile = normalizeUser(profile);

        if (normalizedProfile) {
            localStorage.setItem('userRole', normalizedProfile.role);
        } else {
            localStorage.setItem('userRole', ROLES.GUEST);
        }

        return {
            address: account,
            ...normalizedProfile,
            relayer: relayerInfo
        };
    }, [getUserInfo, setStage]);

    const routeUser = useCallback((user) => {
        if (!user || !user.role) return navigate('/pending-approval');

        switch (user.role) {
            case ROLES.DOCTOR: return navigate('/doctor');
            case ROLES.PATIENT: return navigate('/patient');
            case ROLES.ASSISTANT: return navigate('/assistant');
            case ROLES.HOSPITAL_ADMIN: return navigate('/hospital');
            case ROLES.SUPER_ADMIN: return navigate('/admin');
            default: return navigate('/pending-approval');
        }
    }, [navigate]);

    // ─── STATE MACHINE CORE ───
    useEffect(() => {
        // [WEB3AUTH INIT START] — log once when SDK first becomes ready
        if (status === 'ready' && !initLoggedRef.current) {
            initLoggedRef.current = true;
            console.log('[WEB3AUTH INIT START] SDK status: ready — modal initialized successfully');
            console.log('[AUTH STATE]', { status, authState: 'ready' });
        }

        if (status === 'ready') {
            setAuthState('ready');
            return;
        }

        if (status === 'connecting') {
            setAuthState('connecting');
            console.log('[AUTH STATE]', { status: 'connecting' });
            return;
        }

        if (status === 'connected' && provider && !hasSyncedRef.current) {
            hasSyncedRef.current = true;
            console.log('[WALLET CONNECT] Provider available, beginning app sync');

            const sync = async () => {
                try {
                    setAuthState('syncing');
                    console.log('[AUTH STATE]', { status: 'syncing' });

                    const fullUser = await loginOp.execute(() =>
                        performAppSync(provider, web3auth)
                    );

                    setUser(fullUser);
                    setAuthState('authenticated');

                    // ─── Phase 3: Init Success ───
                    console.log('[WEB3AUTH INIT SUCCESS] User authenticated');
                    console.log('[AUTH STATE]', { status: 'authenticated', role: fullUser?.role, address: fullUser?.address });
                    console.log('[AUTH FLOW] ✅ COMPLETE');

                } catch (err) {
                    console.error("[WEB3AUTH INIT FAILURE]", err);
                    console.error("[AUTH STATE]", { status: 'error', message: err?.message });
                    hasSyncedRef.current = false;
                    setAuthError(err);
                    setAuthState('error');
                }
            };

            sync();
        }

        if (status === 'errored') {
            console.error('[WEB3AUTH INIT FAILURE] SDK status: errored');
            console.error('[AUTH STATE]', { status: 'errored' });
            hasSyncedRef.current = false;
            setAuthState('error');
        }

    }, [status, provider, performAppSync, loginOp]);

    // ─── ROUTING (SEPARATED CLEANLY) ───
    useEffect(() => {
        if (authState === 'authenticated' && user) {
            if (location.pathname === '/' || location.pathname === '/login') {
                routeUser(user);
            }
        }
    }, [authState, user, routeUser, location.pathname]);

    // ─── LOGIN ───
    const login = async () => {
        try {
            setAuthState('connecting');
            await connect();
        } catch (err) {
            console.error('[WEB3AUTH INIT FAILURE] connect() threw:', err?.message);
            setAuthState('error');
        }
    };

    // ─── LOGOUT ───
    const logout = async () => {
        await officialLogout();

        hasSyncedRef.current = false;
        initLoggedRef.current = false;
        setAuthState('ready');
        setUser(null);
        setAddress(null);
        setAuthError(null);

        localStorage.clear();
    };

    // ─── DERIVED UI STATE ───
    const isLoading = authState === 'connecting' || authState === 'syncing';
    const isAuthenticated = authState === 'authenticated';

    // ─── PROVIDER-BASED SIGNER (Web3Auth-compliant) ───
    const getSigner = useCallback(async () => {
        if (!provider) throw new Error('No Web3Auth provider available');
        const ethersProvider = new ethers.BrowserProvider(provider);
        return ethersProvider.getSigner();
    }, [provider]);

    // ─── Phase 6: Failsafe Error Card ───
    if (authState === 'error' && authError) {
        return (
            <div style={{
                position: 'fixed', inset: 0, zIndex: 9999,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'rgba(0,0,0,0.85)', fontFamily: 'monospace'
            }}>
                <div style={{
                    background: '#1a1a2e', border: '2px solid #e74c3c',
                    borderRadius: '12px', padding: '32px 40px',
                    maxWidth: '520px', width: '90%', color: '#eee',
                    boxShadow: '0 0 40px rgba(231,76,60,0.4)'
                }}>
                    <h2 style={{ color: '#e74c3c', marginTop: 0 }}>⛔ Authentication Failed</h2>
                    <p style={{ color: '#ccc', lineHeight: 1.6 }}>
                        Web3Auth could not initialize. This is usually caused by a missing or invalid
                        <code style={{ background: '#111', padding: '2px 6px', borderRadius: 4, margin: '0 4px' }}>
                            VITE_WEB3AUTH_CLIENT_ID
                        </code>
                        in <code style={{ background: '#111', padding: '2px 6px', borderRadius: 4 }}>frontend/.env</code>.
                    </p>
                    <details style={{ marginTop: 12 }}>
                        <summary style={{ cursor: 'pointer', color: '#e74c3c' }}>Error details</summary>
                        <pre style={{
                            background: '#111', padding: '12px', borderRadius: 6,
                            fontSize: '12px', overflowX: 'auto', color: '#f39c12',
                            marginTop: 8, whiteSpace: 'pre-wrap', wordBreak: 'break-word'
                        }}>
                            {authError?.message || String(authError)}
                        </pre>
                    </details>
                    <button
                        onClick={() => { setAuthError(null); setAuthState('ready'); hasSyncedRef.current = false; }}
                        style={{
                            marginTop: 20, padding: '10px 24px', background: '#e74c3c',
                            border: 'none', borderRadius: 6, color: '#fff',
                            cursor: 'pointer', fontWeight: 'bold', fontSize: '14px'
                        }}
                    >
                        Retry
                    </button>
                </div>
            </div>
        );
    }

    return (
        <Web3AuthContext.Provider value={{
            authState,
            isLoading,
            isAuthenticated,
            user,
            address,
            walletAddress: address,
            authError,
            loadingStage,
            login,
            logout,
            getSigner,
            provider,
        }}>
            <BlockchainLoader {...loginOp} isVisible={loginOp.isLoading} />
            {children}
        </Web3AuthContext.Provider>
    );
};