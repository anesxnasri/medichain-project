import { createContext, useContext, useState, useEffect } from 'react';
import { ethers } from 'ethers';
import UserRegistryABI from '../contracts/UserRegistry.json';
import MedicalRecordsABI from '../contracts/MedicalRecords.json';
import { CONTRACT_ADDRESSES, ROLES } from '../utils/constants';

const Web3Context = createContext();

export const useWeb3 = () => {
    const context = useContext(Web3Context);
    if (!context) {
        throw new Error('useWeb3 must be used within Web3Provider');
    }
    return context;
};

export const Web3Provider = ({ children }) => {
    const [account, setAccount] = useState(null);
    const [provider, setProvider] = useState(null);
    const [signer, setSigner] = useState(null);
    const [userRegistry, setUserRegistry] = useState(null);
    const [medicalRecords, setMedicalRecords] = useState(null);
    const [userRole, setUserRole] = useState(ROLES.NONE);
    const [userInfo, setUserInfo] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);

    // Connect to MetaMask
    const connectWallet = async () => {
        try {
            setIsLoading(true);
            setError(null);

            let ethProvider = window.ethereum;

            // EIP-6963: Always check for multiple providers to find MetaMask specifically
            // This handles cases where another wallet (like Phantom) has hijacked window.ethereum
            if (window.ethereum?.providers) {
                const metaMaskProvider = window.ethereum.providers.find(p => p.isMetaMask);
                if (metaMaskProvider) {
                    ethProvider = metaMaskProvider;
                }
            }

            if (!ethProvider) {
                // Fallback: Check if we can find a provider that looks like MetaMask
                if (window.ethereum?.isMetaMask) {
                    ethProvider = window.ethereum;
                }
            }

            if (!ethProvider) {
                throw new Error('MetaMask is not installed! Please install MetaMask to use this app.');
            }

            // Request accounts
            const accounts = await ethProvider.request({
                method: 'eth_requestAccounts'
            });

            // Check if we are on the correct network (Sepolia)
            const chainId = await ethProvider.request({ method: 'eth_chainId' });
            const SEPOLIA_CHAIN_ID = '0xaa36a7'; // 11155111

            if (chainId !== SEPOLIA_CHAIN_ID) {
                try {
                    await ethProvider.request({
                        method: 'wallet_switchEthereumChain',
                        params: [{ chainId: SEPOLIA_CHAIN_ID }],
                    });
                } catch (switchError) {
                    // This error code indicates that the chain has not been added to MetaMask.
                    if (switchError.code === 4902) {
                        try {
                            await ethProvider.request({
                                method: 'wallet_addEthereumChain',
                                params: [
                                    {
                                        chainId: SEPOLIA_CHAIN_ID,
                                        chainName: 'Sepolia',
                                        rpcUrls: ['https://ethereum-sepolia.publicnode.com'],
                                        nativeCurrency: {
                                            name: 'Sepolia ETH',
                                            symbol: 'ETH',
                                            decimals: 18
                                        },
                                        blockExplorerUrls: ['https://sepolia.etherscan.io']
                                    },
                                ],
                            });
                        } catch (addError) {
                            console.error('Error adding Sepolia network:', addError);
                            setError('Please switch to Sepolia network manually.');
                            setIsLoading(false);
                            return;
                        }
                    } else {
                        console.error('Error switching network:', switchError);
                        setError('Please switch to Sepolia network manually.');
                        setIsLoading(false);
                        return;
                    }
                }
            }

            // Create ethers provider
            const ethersProvider = new ethers.BrowserProvider(ethProvider);
            const ethersSigner = await ethersProvider.getSigner();

            setAccount(accounts[0]);
            setProvider(ethersProvider);
            setSigner(ethersSigner);

            // Initialize contracts
            await initializeContracts(ethersSigner);

            setIsLoading(false);
        } catch (err) {
            console.error('Error connecting wallet:', err);
            // Handle specific error cases
            if (err.code === 4001) {
                setError('Please connect your wallet to continue.');
            } else if (err.message.includes('Cannot assign to read only property')) {
                setError('Wallet extension conflict detected. Please disable other wallet extensions (like Phantom or Coinbase Wallet) and reload.');
            } else {
                setError(err.message || 'Failed to connect wallet');
            }
            setIsLoading(false);
        }
    };

    // Initialize contracts
    const initializeContracts = async (signer) => {
        try {
            const userRegistryAddress = CONTRACT_ADDRESSES.USER_REGISTRY;
            const medicalRecordsAddress = CONTRACT_ADDRESSES.MEDICAL_RECORDS;

            if (!userRegistryAddress || !medicalRecordsAddress) {
                console.warn('Contract addresses not configured');
                return;
            }

            const userRegistryContract = new ethers.Contract(
                userRegistryAddress,
                UserRegistryABI.abi,
                signer
            );

            const medicalRecordsContract = new ethers.Contract(
                medicalRecordsAddress,
                MedicalRecordsABI.abi,
                signer
            );

            setUserRegistry(userRegistryContract);
            setMedicalRecords(medicalRecordsContract);

            // Get user role and info
            await loadUserData(userRegistryContract, await signer.getAddress());
        } catch (err) {
            console.error('Error initializing contracts:', err);
            setError(err.message);
        }
    };

    // Load user data
    const loadUserData = async (contract, address) => {
        try {
            // Verify contract is connected
            if (!contract) {
                console.warn('Contract not initialized');
                return;
            }

            // Verify address is valid
            if (!ethers.isAddress(address)) {
                console.warn('Invalid address:', address);
                return;
            }

            // Try to get role
            try {
                const role = await contract.userRoles(address);
                setUserRole(Number(role));
            } catch (err) {
                console.error('Error fetching user role:', err);
                // If this fails, it might be because the contract is not deployed or network is wrong
                if (err.code === 'BAD_DATA') {
                    setError('Could not connect to contract. Please check if you are on the correct network (Sepolia).');
                }
                return;
            }

            // Check registration status
            try {
                const isRegistered = await contract.isUserRegistered(address);
                if (isRegistered) {
                    const user = await contract.users(address);
                    setUserInfo({
                        wallet: user.wallet,
                        role: Number(user.role),
                        profileIpfsHash: user.profileIpfsHash,
                        registeredAt: user.registeredAt,
                        isActive: user.isActive
                    });
                }
            } catch (err) {
                console.error('Error fetching user details:', err);
            }
        } catch (err) {
            console.error('Error loading user data:', err);
            setError('Failed to load user data. Please check your connection.');
        }
    };

    // Disconnect wallet
    const disconnectWallet = () => {
        setAccount(null);
        setProvider(null);
        setSigner(null);
        setUserRegistry(null);
        setMedicalRecords(null);
        setUserRole(ROLES.NONE);
        setUserInfo(null);
    };

    // Listen for account changes
    useEffect(() => {
        if (window.ethereum) {
            window.ethereum.on('accountsChanged', (accounts) => {
                if (accounts.length === 0) {
                    disconnectWallet();
                } else {
                    setAccount(accounts[0]);
                    if (signer) {
                        loadUserData(userRegistry, accounts[0]);
                    }
                }
            });

            window.ethereum.on('chainChanged', () => {
                window.location.reload();
            });
        }

        return () => {
            if (window.ethereum) {
                window.ethereum.removeAllListeners('accountsChanged');
                window.ethereum.removeAllListeners('chainChanged');
            }
        };
    }, [signer, userRegistry]);

    const value = {
        account,
        provider,
        signer,
        userRegistry,
        medicalRecords,
        userRole,
        userInfo,
        isLoading,
        error,
        connectWallet,
        disconnectWallet,
        loadUserData
    };

    return <Web3Context.Provider value={value}>{children}</Web3Context.Provider>;
};
