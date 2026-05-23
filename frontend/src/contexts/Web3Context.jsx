import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { ethers } from 'ethers';

import { useWeb3Auth } from './Web3AuthContext';

import UserRegistryABI from '../contracts/UserRegistry.json';
import MedicalRecordsABI from '../abis/MedicalRecords.json';
import AppointmentSystemABI from '../contracts/AppointmentSystem.json';

import { CONTRACT_ADDRESSES, ROLES } from '../utils/constants';
import { normalizeUserRole } from '../shared/constants/roles';
import { setWalletHeader } from '../utils/api';

const Web3Context = createContext(null);

/** Safe fallback returned by useWeb3 when called outside the provider (e.g. during HMR). */
const WEB3_FALLBACK = Object.freeze({
    account: null,
    signer: null,
    provider: null,
    web3authProvider: null,
    userRegistry: null,
    medicalRecords: null,
    appointmentSystem: null,
    userRole: 'NONE',
    userInfo: null,
    isLoading: true,
    isLoggingIn: false,
    isReady: false,
    isInitializing: true,
    authState: 'initializing',
    error: null,
    connectWallet: () => {},
    disconnectWallet: () => {},
    ensureConnection: () => Promise.resolve(null),
    initBlockchain: () => Promise.resolve(),
});

export const Web3Provider = ({ children }) => {
    const {
        web3authProvider,
        isAuthenticated,
        authState,
        isLoading: authLoading,
        walletAddress,
        user: authUser,
        logout: authLogout,
        login: authLogin
    } = useWeb3Auth();

    const [account, setAccount] = useState(null);
    const [signer, setSigner] = useState(null);
    const [readProvider, setReadProvider] = useState(null);

    const [contracts, setContracts] = useState({
        userRegistry: null,
        medicalRecords: null,
        appointmentSystem: null
    });

    const [userRole, setUserRole] = useState(ROLES.NONE);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);

    const initializedRef = useRef(false);

    const RPC_URL = import.meta.env.VITE_RPC_URL || "http://127.0.0.1:8545";

    /* -----------------------------
        INIT BLOCKCHAIN ONCE ONLY
    ------------------------------*/
    const initBlockchain = useCallback(async () => {
        if (!web3authProvider || initializedRef.current) return;

        try {
            setIsLoading(true);
            initializedRef.current = true;

            console.log("🔄 Initializing blockchain layer...");
            const browserProvider = new ethers.BrowserProvider(web3authProvider);

            const ethersSigner = await browserProvider.getSigner();
            const address = await ethersSigner.getAddress();

            const staticProvider = new ethers.JsonRpcProvider(RPC_URL);

            setAccount(address);
            setWalletHeader(address);
            setSigner(ethersSigner);
            setReadProvider(staticProvider);

            const makeContract = (addr, abi, providerOrSigner) =>
                addr ? new ethers.Contract(addr, abi.abi, providerOrSigner) : null;

            const contractsObj = {
                userRegistry: makeContract(CONTRACT_ADDRESSES.USER_REGISTRY, UserRegistryABI, staticProvider),
                medicalRecords: makeContract(CONTRACT_ADDRESSES.MEDICAL_RECORDS, MedicalRecordsABI, staticProvider),
                appointmentSystem: makeContract(CONTRACT_ADDRESSES.APPOINTMENT_SYSTEM, AppointmentSystemABI, staticProvider)
            };

            setContracts(contractsObj);

            const savedRole = normalizeUserRole(localStorage.getItem('userRole'));
            setUserRole(savedRole);

            console.log("✅ Blockchain initialized:", address);

        } catch (err) {
            console.error("❌ Blockchain init failed:", err);
            setError(err.message);
            initializedRef.current = false;
        } finally {
            setIsLoading(false);
        }
    }, [web3authProvider]);

    /* -----------------------------
        RESET WHEN LOGOUT
    ------------------------------*/
    useEffect(() => {
        if (!isAuthenticated) {
            initializedRef.current = false;
            setAccount(null);
            setSigner(null);
            setContracts({
                userRegistry: null,
                medicalRecords: null,
                appointmentSystem: null
            });
        }
    }, [isAuthenticated]);

    /* -----------------------------
        SINGLE CONTROLLED SYNC
    ------------------------------*/
    useEffect(() => {
        if (authLoading) return;
        if (!isAuthenticated) return;

        if (web3authProvider) {
            initBlockchain();
        } else if (walletAddress) {
            setAccount(walletAddress);
            setWalletHeader(walletAddress);
        }

        const role = normalizeUserRole(localStorage.getItem('userRole'));
        setUserRole(role);

    }, [isAuthenticated, authLoading, walletAddress, web3authProvider, initBlockchain]);

    /* -----------------------------
        SAFE CONNECTION CHECK
    ------------------------------*/
    const ensureConnection = useCallback(async () => {
        console.log('[ENSURE CONNECTION] Checking active blockchain connections...');
        if (contracts.medicalRecords && signer) {
            console.log('[ENSURE CONNECTION] Connection exists. Reusing active contracts.');
            return { ...contracts, signer };
        }
        console.log('[ENSURE CONNECTION] Connection missing. Initiating blockchain layer...');
        await initBlockchain();
        return { ...contracts, signer };
    }, [contracts, signer, initBlockchain]);

    /* -----------------------------
        PROVIDER VALUE
    ------------------------------*/
    return (
        <Web3Context.Provider value={{
            account,
            signer,
            provider: readProvider,
            web3authProvider,

            ...contracts,

            userRole,
            userInfo: authUser,

            isLoading: isLoading || authLoading,
            isLoggingIn: ['connecting', 'syncing'].includes(authState),
            // isReady: true only once auth has completed AND account is resolved
            isReady: authState === 'authenticated' && !!account,
            isInitializing: authState === 'initializing',
            authState,
            error,

            connectWallet: authLogin,
            disconnectWallet: authLogout,

            ensureConnection,
            initBlockchain
        }}>
            {children}
        </Web3Context.Provider>
    );
};

export const useWeb3 = () => {
    const ctx = useContext(Web3Context);
    // Return the safe fallback if this hook is called outside the provider
    // (can happen during HMR, SSR, or incorrect tree structure).
    if (ctx === null || ctx === undefined) {
        return WEB3_FALLBACK;
    }
    return ctx;
};