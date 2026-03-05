import React, { createContext, useContext, useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { useWeb3Auth } from './Web3AuthContext';

// Import ABIs from paths verified in the project
import UserRegistryABI from '../contracts/UserRegistry.json';
import MedicalRecordsABI from '../abis/MedicalRecords.json';
import AppointmentSystemABI from '../contracts/AppointmentSystem.json';

// Import Addresses and Constants
import { CONTRACT_ADDRESSES, ROLES } from '../utils/constants';
import { setWalletHeader } from '../utils/api';

const Web3Context = createContext();

export const Web3Provider = ({ children }) => {
    const [account, setAccount] = useState(null);
    const [provider, setProvider] = useState(null);
    const [signer, setSigner] = useState(null);
    const [userRegistry, setUserRegistry] = useState(null);
    const [medicalRecords, setMedicalRecords] = useState(null);
    const [appointmentSystem, setAppointmentSystem] = useState(null);
    const [userRole, setUserRole] = useState(ROLES.NONE);
    const [userInfo, setUserInfo] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    // Use localhost Hardhat node for read-only blockchain queries
    const RPC_URL = "http://127.0.0.1:8545";

    const {
        provider: web3authProvider,
        loggedIn,
        isLoading: authLoading,
        loadingStage,
        userInfo: authUserInfo,
        walletAddress,
        user: backendUser,
        logout: authLogout,
        login: authLogin
    } = useWeb3Auth();

    const loadBlockchainData = async () => {
        try {
            if (!web3authProvider) {
                // If no provider, we can't load write-contracts.
                // We could load read-only if we wanted, but for now just stop loading.
                setIsLoading(false);
                return;
            }

            console.log("🔄 Connecting to Blockchain...");

            // 1. Setup Static Provider (Read-Only) — connects to local Hardhat node
            const staticProvider = new ethers.JsonRpcProvider(RPC_URL);

            // 2. Setup Web3 Provider & Signer from Web3Auth (for signing meta-txs only)
            const browserProvider = new ethers.BrowserProvider(web3authProvider);
            const ethersSigner = await browserProvider.getSigner();
            const address = await ethersSigner.getAddress();

            console.log("✅ Wallet Connected (Web3Context):", address);

            setAccount(address);
            setWalletHeader(address);
            setProvider(staticProvider);
            setSigner(ethersSigner);

            // 3. Initialize Contracts with READ-ONLY provider
            //    Write operations go through sendGaslessTransaction() which only needs
            //    contract.target and contract.interface — no signer required on the contract.
            const safeContract = (addr, abi, providerOrSigner) => {
                 if(!addr) return null;
                 return new ethers.Contract(addr, abi, providerOrSigner);
            };

            const userRegistryContract = safeContract(CONTRACT_ADDRESSES.USER_REGISTRY, UserRegistryABI.abi, staticProvider);
            const medicalRecordsContract = safeContract(CONTRACT_ADDRESSES.MEDICAL_RECORDS, MedicalRecordsABI.abi, staticProvider);
            const appointmentSystemContract = safeContract(CONTRACT_ADDRESSES.APPOINTMENT_SYSTEM, AppointmentSystemABI.abi, staticProvider);

            setUserRegistry(userRegistryContract);
            setMedicalRecords(medicalRecordsContract);
            setAppointmentSystem(appointmentSystemContract);

            return { userRegistry: userRegistryContract, medicalRecords: medicalRecordsContract, appointmentSystem: appointmentSystemContract, signer: ethersSigner };

        } catch (err) {
            console.error("❌ Blockchain Load Error:", err);
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        const sync = async () => {
            // If Web3Auth is still loading, wait
            if (authLoading) {
                 return;
            }

            if (loggedIn) {
                const savedRole = localStorage.getItem('userRole');
                const roleId = savedRole ? parseInt(savedRole) : (ROLES.GUEST || 0);
                
                // Only load if not already loaded or address changed
                if(!account || account !== walletAddress) {
                    await loadBlockchainData();
                }
                
                setUserRole(roleId);
                // ... rest of user info setter
            } else {
                 // Not logged in, stop loading
                 setIsLoading(false);
            }
        };
        sync();
    }, [loggedIn, authLoading, walletAddress]);

    const ensureConnection = async () => {
        if (medicalRecords && signer) return { medicalRecords, signer };
        return await loadBlockchainData();
    };

    return (
        <Web3Context.Provider value={{
            account,
            provider,
            web3authProvider,
            signer,
            userRegistry,
            medicalRecords,
            appointmentSystem,
            userRole,
            userInfo,
            isLoading,
            isLoggingIn: authLoading, // Pass authLoading as isLoggingIn
            loadingStage,
            error,
            connectWallet: authLogin,
            disconnectWallet: authLogout,
            ensureConnection,
            loadBlockchainData
        }}>
            {children}
        </Web3Context.Provider>
    );
};

export const useWeb3 = () => useContext(Web3Context);
