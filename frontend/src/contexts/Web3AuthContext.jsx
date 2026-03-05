import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Web3Auth } from "@web3auth/modal";
import { CHAIN_NAMESPACES, WEB3AUTH_NETWORK } from "@web3auth/base";
import { EthereumPrivateKeyProvider } from "@web3auth/ethereum-provider";
import api from '../utils/api';
import EthCrypto from 'eth-crypto';
import { ROLES } from '../utils/constants';

const Web3AuthContext = createContext();

export const useWeb3Auth = () => useContext(Web3AuthContext);

const clientId = "BCmJlCiJslVf_Fy5Yjp3PwkmPV9ZOBbus9qaAB8TlN20VUZmBikO9946jaXt69cQxRxJscr0pK-nCPFNRYr5W-Q";

const chainConfig = {
    chainNamespace: CHAIN_NAMESPACES.EIP155,
    chainId: "0xaa36a7", // Sepolia
    rpcTarget: "https://1rpc.io/sepolia",
    displayName: "Ethereum Sepolia",
    blockExplorerUrl: "https://sepolia.etherscan.io",
    ticker: "ETH",
    tickerName: "Ethereum",
};

// ─── RPC helpers ───
const rpc = {
    getAccounts: async (provider) => {
        const accounts = await provider.request({ method: "eth_accounts" });
        if (!accounts || accounts.length === 0) throw new Error("No accounts returned from provider");
        return accounts[0];
    },
    getPrivateKey: async (provider) => {
        const methods = ["eth_private_key", "private_key"];
        for (const method of methods) {
            try {
                const pk = await provider.request({ method });
                if (pk) return pk;
            } catch (_) { /* try next */ }
        }
        throw new Error("Could not extract private key from any provider method");
    },
};

export const Web3AuthProvider = ({ children }) => {
    const [web3auth, setWeb3auth] = useState(null);
    const [provider, setProvider] = useState(null);
    const [loggedIn, setLoggedIn] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isInitializing, setIsInitializing] = useState(true);
    const [loadingStage, setLoadingStage] = useState('Initializing Secure Wallet...');
    const [authError, setAuthError] = useState(null); // { type, message, role }
    const [userInfo, setUserInfo] = useState(null);
    const [address, setAddress] = useState(null);
    const [user, setUser] = useState(null);  // { address, privateKey, role, publicKey }
    const onChainSyncRef = useRef({ key: null, promise: null });

    // ─── Reset Identity: Wipe local keys, generate new ones, force server overwrite ───
    const resetIdentity = async () => {
        if (!user?.role || !address) {
            alert("Cannot reset identity: No user role or address identified.");
            return;
        }

        const confirmReset = window.confirm(
            "⚠️ WARNING: This will generate new encryption keys.\n\n" +
            "Old clinical records encrypted with your previous key will become UNREADABLE without a backup.\n" +
            "Would you like to download a 'Secure Backup' before proceeding?\n\n" +
            "If you have lost your primary device and have no backup, click OK to start fresh and lose access to old records.\n" +
            "Click CANCEL if you want to perform a manual backup first."
        );

        if (!confirmReset) return;

        // Secure Backup Mechanism
        const password = prompt("Set a password to encrypt your Secure Backup file:");
        if (password) {
            try {
                const privKey = localStorage.getItem(user.role === 'DOCTOR' ? 'doctor_private_key' : 'user_private_key');
                if (privKey) {
                    const encryptedBackup = EthCrypto.encryptWithPassword(privKey, password);
                    const blob = new Blob([JSON.stringify({ 
                        address, 
                        role: user.role, 
                        payload: encryptedBackup,
                        ts: Date.now() 
                    })], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `medichain_backup_${address.slice(0, 6)}.json`;
                    a.click();
                    alert("Backup initiated. Keep this file and your password safe!");
                }
            } catch (e) {
                console.error("Backup failed", e);
                alert("Backup failed. Proceed with caution.");
            }
        }

        try {
            setIsLoading(true);
            setStage("Resetting Identity & Generating New Keys...");

            // 1. Generate new identity
            const identity = EthCrypto.createIdentity();
            const newPublicKey = identity.publicKey;
            const newPrivateKey = identity.privateKey;

            const role = user.role;
            const storageKey = role === 'DOCTOR' ? 'doctor_public_key' : 'user_public_key';
            const storagePrivKey = role === 'DOCTOR' ? 'doctor_private_key' : 'user_private_key';

            // 2. Force update on Server
            if (role === 'DOCTOR') {
                await api.patch('/doctors/profile', { publicKey: newPublicKey });
            } else if (role === 'PATIENT') {
                await api.patch('/patient/profile', { publicKey: newPublicKey });
            } else {
                await api.patch('/auth/public-key', { publicKey: newPublicKey });
            }

            // 3. Save Locally
            localStorage.setItem(storageKey, newPublicKey);
            localStorage.setItem(storagePrivKey, newPrivateKey);

            console.log("✨ [Auth] Identity reset successfully.");

            // 4. Clear error and reload
            setAuthError(null);
            window.location.reload();
        } catch (err) {
            console.error("❌ [Auth] Identity reset failed:", err);
            alert("Failed to reset identity: " + (err.response?.data?.message || err.message));
        } finally {
            setIsLoading(false);
        }
    };

    // ─── Use this to update the global loading text ───
    const setStage = (text) => {
        console.log(`[Auth Stage] ${text}`);
        setLoadingStage(text);
    };

    // ─── Step 2: Role Discovery ───
    const fetchUserProfile = async (walletAddress) => {
        try {
            // Ensure headers are set for this request
            api.defaults.headers.common['x-wallet-address'] = walletAddress;

            const res = await api.get('/auth/me');
            return res.data; // { id, role, publicKey, ... }
        } catch (error) {
            console.warn("⚠️ [Auth] /auth/me failed. User might be new or not logged in.", error.message);
            return null;
        }
    };

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    const ensureOnChainRegistration = async (userProfile) => {
        if (!userProfile || userProfile.role === 'GUEST') {
            return { success: true, skipped: true };
        }

        const wallet = (userProfile.walletAddress || address || localStorage.getItem('wallet_address') || '').toLowerCase();
        const syncKey = `${wallet}:${userProfile.role}`;

        if (onChainSyncRef.current.key === syncKey && onChainSyncRef.current.promise) {
            return onChainSyncRef.current.promise;
        }

        const syncPromise = (async () => {
            const maxAttempts = 8;
            for (let attempt = 1; attempt <= maxAttempts; attempt++) {
                setStage(`On-Chain Sync Check (${attempt}/${maxAttempts})...`);

                const response = await api.post('/auth/ensure-onchain');
                const result = response?.data || {};

                if (result.success && (result.registered || result.alreadyRegistered || result.skipped)) {
                    setStage('On-Chain Registration Confirmed');
                    return result;
                }

                if (result.pending) {
                    setStage(`Registering on-chain via relayer... (${attempt}/${maxAttempts})`);
                    await sleep(2500);
                    continue;
                }

                throw new Error(result.message || 'On-chain registration failed.');
            }

            throw new Error('On-chain registration is taking too long. Please retry.');
        })();

        onChainSyncRef.current = { key: syncKey, promise: syncPromise };

        try {
            return await syncPromise;
        } finally {
            if (onChainSyncRef.current.key === syncKey) {
                onChainSyncRef.current = { key: null, promise: null };
            }
        }
    };

    // ─── Step 3: Role-Specific Key Sync Service ───
    const syncRoleSpecificKeys = async (userProfile) => {
        if (!userProfile) return null;

        const role = userProfile.role;
        let dbPublicKey = userProfile.publicKey;

        // Determine storage keys based on role
        const storageKey = role === 'DOCTOR' ? 'doctor_public_key' : 'user_public_key';
        const storagePrivKey = role === 'DOCTOR' ? 'doctor_private_key' : 'user_private_key';

        // Check local storage for existing keys
        const localPrivKey = localStorage.getItem(storagePrivKey);

        // 1. HEALING SCENARIO: Missing on Server (New User or Data Loss)
        if (!dbPublicKey) {
            console.log('✨ [Auth] Identity incomplete on server. healing...');

            // Generate new identity
            const identity = EthCrypto.createIdentity();
            const newPublicKey = identity.publicKey;
            const newPrivateKey = identity.privateKey;

            // Save Locally
            localStorage.setItem(storageKey, newPublicKey);
            localStorage.setItem(storagePrivKey, newPrivateKey);

            // Save to DB immediately
            try {
                if (role === 'DOCTOR') {
                    await api.patch('/doctors/profile', { publicKey: newPublicKey });
                } else if (role === 'PATIENT') {
                    await api.patch('/patient/profile', { publicKey: newPublicKey });
                } else {
                    // Generic fallback
                    await api.patch('/auth/public-key', { publicKey: newPublicKey });
                }
                console.log('✨ Identity healed. New keys generated and synced.');
                dbPublicKey = newPublicKey;
            } catch (err) {
                console.error("❌ [Auth] Failed to heal identity:", err);
            }
        }
        // 2. SYNC SCENARIO: Key exists on Server
        else {
            console.log('✅ [Auth] Server key found.');

            // CRITICAL EDGE CASE: Server has key, but Device does not have private key
            if (!localPrivKey) {
                console.error("🚨 [Auth] CRITICAL: Encryption Key Missing on Device.");
                setAuthError({
                    type: 'KEY_MISSING',
                    role: role,
                    message: "Identity key found on server but missing on this device. You will be unable to decrypt clinical records."
                });
                return dbPublicKey; // Still return it to finish init, but state will block
            } else {
                // Good state: Sync public key down just in case
                localStorage.setItem(storageKey, dbPublicKey);
                setAuthError(null);
            }
        }

        return dbPublicKey;
    };

    // ─── Main Init Flow ───
    useEffect(() => {
        const init = async () => {
            setStage("Initializing Secure Wallet...");
            try {
                const privateKeyProvider = new EthereumPrivateKeyProvider({ config: { chainConfig } });
                const web3authInstance = new Web3Auth({
                    clientId,
                    web3AuthNetwork: WEB3AUTH_NETWORK.SAPPHIRE_DEVNET,
                    privateKeyProvider,
                });

                setWeb3auth(web3authInstance);

                // Init Modal
                await web3authInstance.initModal();

                if (web3authInstance.connected && web3authInstance.provider) {
                    const activeProvider = web3authInstance.provider;
                    setProvider(activeProvider);

                    // Step 1: Wallet & Identity
                    setStage("Identified Session. Extracting Keys...");

                    const info = await web3authInstance.getUserInfo();
                    setUserInfo(info);

                    const userAccount = await rpc.getAccounts(activeProvider);
                    const privateKey = await rpc.getPrivateKey(activeProvider);

                    console.log("📍 [Auth] Address:", userAccount);

                    // Store basic wallet data
                    localStorage.setItem('wallet_address', userAccount);
                    localStorage.setItem('private_key', privateKey);

                    setAddress(userAccount);
                    setLoggedIn(true);

                    // Step 1.5: Validate session (links wallet to user in DB, obtains JWT)
                    try {
                        const sessionRes = await api.post('/auth/validate-session', {
                            email: info.email,
                            walletAddress: userAccount,
                        });
                        if (sessionRes.data?.token) {
                            localStorage.setItem('token', sessionRes.data.token);
                            api.defaults.headers.common['Authorization'] = `Bearer ${sessionRes.data.token}`;
                        }
                    } catch (e) {
                        console.warn('⚠️ [Auth] Session validate warning (init):', e.message);
                    }

                    // Step 2: Role Discovery
                    setStage("Identifying User Role...");
                    const userProfile = await fetchUserProfile(userAccount);

                    // Step 2.5: Ensure role user is registered on-chain
                    if (userProfile && userProfile.role && userProfile.role !== 'GUEST') {
                        await ensureOnChainRegistration(userProfile);
                    }

                    // Step 3: Key Sync
                    setStage("Syncing Encryption Keys...");
                    let syncedKey = null;
                    if (userProfile) {
                        try {
                            syncedKey = await syncRoleSpecificKeys(userProfile);
                        } catch (e) {
                            console.error("Key sync error", e);
                        }

                        // Store role in localStorage for synchronous access in other parts
                        // Store role in localStorage for synchronous access in other parts
                        if (userProfile.role) {
                            // Map string role (e.g. 'DOCTOR') to numeric constant (e.g. 3)
                            const numericRole = ROLES[userProfile.role] || userProfile.role;
                            localStorage.setItem('userRole', numericRole);
                        }
                    }

                    // Consolidated User Object
                    const fullUser = {
                        address: userAccount,
                        privateKey,
                        role: ROLES[userProfile?.role] || userProfile?.role || ROLES.GUEST,
                        publicKey: syncedKey || userProfile?.publicKey,
                        ...userProfile
                    };
                    setUser(fullUser);

                    // Switch Chain if needed
                    try {
                        await activeProvider.request({
                            method: "wallet_switchEthereumChain",
                            params: [{ chainId: chainConfig.chainId }],
                        });
                    } catch (e) { /* ignore or handle add chain */ }

                    setStage("Loading Dashboard...");
                    console.log("✅ [Auth] Strict Init Complete.");
                } else {
                    console.log("ℹ️ [Auth] No session. Waiting for login.");
                }
            } catch (error) {
                console.error("❌ [Auth] Init Error:", error);
            } finally {
                // Step 4: Lift Curtain
                setIsInitializing(false);
            }
        };

        // Safety timeout: If init hangs for more than 20s, force UI to load
        const SAFETY_TIMEOUT = setTimeout(() => {
            setIsInitializing((prev) => {
                if (prev) {
                    console.warn("⚠️ [Auth] Init timeout exceeded 20s. Forcing UI load.");
                    return false;
                }
                return prev;
            });
        }, 20000);

        init();

        return () => clearTimeout(SAFETY_TIMEOUT);
    }, []);

    const login = async () => {
        if (!web3auth) return;
        setIsLoading(true);
        try {
            setStage("Opening Secure Login...");
            const web3authProvider = await web3auth.connect();
            setProvider(web3authProvider);

            // Step 1
            setStage("Extracting Wallet Identity...");
            const info = await web3auth.getUserInfo();
            setUserInfo(info);
            const userAccount = await rpc.getAccounts(web3authProvider);
            const privateKey = await rpc.getPrivateKey(web3authProvider);

            localStorage.setItem('wallet_address', userAccount);
            localStorage.setItem('private_key', privateKey);
            setAddress(userAccount);
            setLoggedIn(true);

            // Step 2: Validate session first (links wallet to user in DB)
            setStage("Validating Session...");
            try {
                const sessionRes = await api.post('/auth/validate-session', {
                    email: info.email,
                    walletAddress: userAccount
                });
                if (sessionRes.data?.token) {
                    localStorage.setItem('token', sessionRes.data.token);
                    api.defaults.headers.common['Authorization'] = `Bearer ${sessionRes.data.token}`;
                }
            } catch (e) { console.warn("Session validate warning", e.message); }

            // Step 3: Now fetch profile (wallet should be linked)
            setStage("Fetching User Profile...");
            const userProfile = await fetchUserProfile(userAccount);

            // Step 3.5: Ensure role user is registered on-chain
            if (userProfile && userProfile.role && userProfile.role !== 'GUEST') {
                await ensureOnChainRegistration(userProfile);
            }

            // Step 4
            setStage("Syncing Encryption Keys...");
            let syncedKey = null;
            if (userProfile) {
                syncedKey = await syncRoleSpecificKeys(userProfile);
                if (userProfile.role) {
                    const numericRole = ROLES[userProfile.role] || userProfile.role;
                    localStorage.setItem('userRole', numericRole);
                }
            }

            const fullUser = {
                address: userAccount,
                privateKey,
                role: ROLES[userProfile?.role] || userProfile?.role || ROLES.GUEST,
                publicKey: syncedKey || userProfile?.publicKey,
                ...userProfile
            };
            setUser(fullUser);

            setStage("Redirecting...");

            // Step 5: Routing
            // Determine redirection based on role
            const role = userProfile?.role;
            if (role === 'DOCTOR') window.location.href = '/doctor';
            else if (role === 'PATIENT') window.location.href = '/patient';
            else if (role === 'ASSISTANT') window.location.href = '/assistant';
            else if (role === 'HOSPITAL_ADMIN') window.location.href = '/hospital';
            else if (role === 'SUPER_ADMIN') window.location.href = '/admin';
            else window.location.href = '/pending-approval';

        } catch (error) {
            console.error("Login Failed:", error);
        } finally {
            setIsLoading(false);
            setIsInitializing(false);
        }
    };

    const logout = async () => {
        if (!web3auth) return;
        try {
            await web3auth.logout();
            setLoggedIn(false);
            setUser(null);
            setAddress(null);
            setUserInfo(null);
            setAuthError(null);
            localStorage.clear();
        } catch (e) { console.error(e); }
    };

    const getPrivateKey = async () => user?.privateKey || localStorage.getItem('private_key');

    return (
        <Web3AuthContext.Provider value={{
            provider,
            loggedIn,
            isConnected: loggedIn,
            address,
            walletAddress: address,
            user,
            isLoading,
            isInitializing,
            loadingStage, // Exposed for UI
            authError,     // Added
            resetIdentity, // Added
            userInfo,
            login,
            logout,
            getPrivateKey
        }}>
            {children}
        </Web3AuthContext.Provider>
    );
};
