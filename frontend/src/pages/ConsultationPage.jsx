import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { useWeb3 } from '../contexts/Web3Context';
import { useWeb3Auth } from '../contexts/Web3AuthContext';
import {
    Stethoscope,
    User,
    History,
    FileText,
    Activity,
    Clock,
    ChevronLeft,
    Save,
    AlertCircle,
    CheckCircle2,
    Calendar,
    Thermometer,
    Droplets,
    Loader2,
    CalendarPlus,
    X
} from 'lucide-react';
import { uploadSecureRecord } from '../utils/recordManager';
import { ethers } from 'ethers';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';

import BlockchainLoader from '../components/ui/BlockchainLoader';
import { useBlockchainOperation } from '../hooks/useBlockchainOperation';

const ConsultationPage = () => {
    const { appointmentId } = useParams();
    const navigate = useNavigate();
    const { t } = useTranslation();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [patient, setPatient] = useState(null);
    const [appointment, setAppointment] = useState(null);
    const [saving, setSaving] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const {
        userInfo,
        medicalRecords,
        provider,
        signer,
        isBlockchainReady,
        ensureConnection,
        isLoading: web3Loading
    } = useWeb3();

    const {
        provider: authProvider,
        isAuthenticated,
        isLoading: authLoading,
        address: userAddress
    } = useWeb3Auth();

    if (authLoading) {
        return (
            <div className="flex justify-center items-center h-screen bg-slate-50">
                <div className="text-center">
                    <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mx-auto mb-4" />
                    <p className="text-slate-500 font-medium font-bold">Loading Wallet...</p>
                </div>
            </div>
        );
    }

    const consultationOp = useBlockchainOperation({
        steps: ["Preparing record...", "Submitting to blockchain...", "Waiting for confirmation...", "Saving to database..."],
        operationLabel: "Creating Medical Record"
    });

    // Form State
    const [formData, setFormData] = useState({
        diagnosis: '',
        prescription: '',
        notes: ''
    });

    // Request Follow-up State
    const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
    const [requestSubmitting, setRequestSubmitting] = useState(false);
    const [requestForm, setRequestForm] = useState({
        notes: '',
        priority: 'NORMAL',
        timeframe: '1_WEEK',
        suggestedDate: ''
    });

    const handleRequestSubmit = async () => {
        if (!requestForm.notes.trim()) {
            alert("Please provide a reason for the follow-up.");
            return;
        }

        try {
            setRequestSubmitting(true);
            await api.post('/appointments/request', {
                // FIX 1: Always use patient.userId (User.id) — NEVER walletAddress
                patientProfileId: patient?.userId || patient?.id,
                patientId: patient?.userId || patient?.id, // fallback
                suggestedDate: requestForm.suggestedDate || new Date().toISOString(),
                notes: requestForm.notes,
                priority: requestForm.priority,
                timeframe: requestForm.timeframe
            });
            setIsRequestModalOpen(false);
            alert("Request sent to assistant successfully.");
            setRequestForm({ notes: '', priority: 'NORMAL', timeframe: '1_WEEK', suggestedDate: '' });
        } catch (err) {
            console.error("Failed to request follow-up:", err);
            alert(`Failed to send request: ${err.response?.data?.message || err.message}`);
        } finally {
            setRequestSubmitting(false);
        }
    };

    useEffect(() => {
        const fetchContext = async () => {
            try {
                if (!appointmentId) return;

                console.log("[ConsultationPage] initializing with ID:", appointmentId);

                // 1. Fetch Appointment
                // We assume the ID in the URL is an Appointment/Consultation ID (UUID)
                const aptResponse = await api.get(`/appointments/${appointmentId}`);

                if (!aptResponse?.data) {
                    throw new Error(t('consultation.messages.appointment_not_found') || "Appointment not found");
                }

                setAppointment(aptResponse.data);
                console.log("[ConsultationPage] Appointment loaded:", aptResponse.data.id);

                // 2. Extract Patient ID
                // Handle different response structures safely
                const patientProfileId = aptResponse.data.patientProfileId || aptResponse.data.patient?.id || aptResponse.data.patientId;

                if (!patientProfileId) {
                    console.error("[ConsultationPage] No patient ID found in appointment:", aptResponse.data);
                    throw new Error(t('consultation.messages.patient_identity_missing') || "Patient identity missing from appointment record");
                }

                // 3. Fetch Patient Profile
                // We use the patientProfileId (User ID) to get the profile
                try {
                    const patientResponse = await api.get(`/doctors/patient/${patientProfileId}`);

                    if (!patientResponse?.data) {
                        throw new Error("Patient data is empty");
                    }

                    const patientData = patientResponse.data;

                    // Normalize info safely
                    if (!patientData.publicKey && patientData.public_key) {
                        patientData.publicKey = patientData.public_key;
                    }

                    console.log("[Consultation] Patient loaded:", patientData.name);
                    setPatient(patientData);
                } catch (patientErr) {
                    console.error("[ConsultationPage] Failed to fetch patient details:", patientErr);
                    throw new Error(t('consultation.messages.patient_fetch_failed') || "Failed to retrieve patient details");
                }

                setError(null);
            } catch (err) {
                console.error("Error fetching consultation context:", err);
                setError(err.response?.data?.message || err.message || t('consultation.messages.load_context_error'));
            } finally {
                setLoading(false);
            }
        };

        fetchContext();
    }, [appointmentId, t]);

    // ─── Polling: Keep Patient Data Live (e.g. for incoming Public Key) ───
    useEffect(() => {
        if (!appointment) return;

        const patientProfileId = appointment.patientProfileId || appointment.patient?.id || appointment.patientId;
        if (!patientProfileId) return;

        const pollPatient = async () => {
            // Efficiency: Only poll when window is focused
            if (document.visibilityState !== 'visible') return;

            try {
                // We use the patientId (User ID) to get the profile
                const patientResponse = await api.get(`/doctors/patient/${patientProfileId}`);

                if (patientResponse?.data) {
                    const patientData = patientResponse.data;
                    // Normalize info safely
                    if (!patientData.publicKey && patientData.public_key) {
                        patientData.publicKey = patientData.public_key;
                    }

                    // Update state silently
                    setPatient(prev => {
                        // Optional: Deep comparison could prevent re-renders,
                        // but for this frequency, direct update is acceptable.
                        return patientData;
                    });
                }
            } catch (err) {
                // Silent failure on polling is preferred to not disturb UI
                console.warn("[Consultation] Background patient poll failed:", err.message);
            }
        };

        // Poll every 5 seconds
        const intervalId = setInterval(pollPatient, 5000);

        return () => clearInterval(intervalId);
    }, [appointment]);

    const handleSaveRecord = async (e) => {
        e.preventDefault();

        console.log('Save Debug:', { patient, appointment });
        let bootStage = 'CONSULTATION BOOT';
        const getErrorStack = (err) => err?.stack || err?.cause?.stack || null;
        const emitBootLog = (label, details = {}) => {
            console.log(`[${label}]`, {
                sessionId: appointmentId || null,
                chainId: details.chainId ?? null,
                contractAddress: details.contractAddress ?? null,
                providerAvailable: details.providerAvailable ?? null,
                signerAddress: details.signerAddress ?? null,
                errorStack: details.errorStack ?? null,
                ...details,
            });
        };
        const emitBootFailure = (stage, err, details = {}) => {
            console.error('[BOOT FAILURE]', {
                sessionId: appointmentId || null,
                chainId: details.chainId ?? null,
                contractAddress: details.contractAddress ?? null,
                providerAvailable: details.providerAvailable ?? null,
                signerAddress: details.signerAddress ?? null,
                stage,
                errorMessage: err?.message || 'Unknown error',
                errorStack: getErrorStack(err),
                ...details,
            });
        };
        const resolveSignerAddress = async (candidate) => {
            try {
                if (candidate?.getAddress) {
                    return await candidate.getAddress();
                }
            } catch (error) {
                // Keep diagnostics non-fatal.
            }
            return signer?.address || userAddress || null;
        };

        emitBootLog('CONSULTATION BOOT', {
            providerAvailable: !!provider,
            signerAddress: signer?.address || null,
            contractAddress: import.meta.env.VITE_FORWARDER_ADDRESS || null,
            walletConnected: !!userAddress,
            web3Loading: !!web3Loading,
        });

        // Soft Failure: Check if patient data actually exists in state
        if (!patient) {
            console.error("[Consultation] Cannot save: Patient data missing from state.");
            // Assuming toast is available, or use alert/setError
            alert(t('consultation.error.context_missing') || "Cannot save: Patient data missing.");
            return;
        }

        setIsSubmitting(true);

        // Guard: Ensure data is fully loaded
        if (!patient || !appointment) {
            console.error("[Consultation] Cannot save: Patient or Appointment context missing.");
            alert(t('consultation.error.context_missing') || "Patient data not fully loaded. Please refresh.");
            setIsSubmitting(false);
            return;
        }

        if (!isBlockchainReady) {
            toast.warn('Wallet still initializing...');
            console.warn('[Consultation] Wallet readiness gate blocked save attempt.', {
                providerAvailable: !!provider,
                signerReady: !!signer,
                chainId: null,
                medicalRecordsReady: !!medicalRecords,
            });
            setIsSubmitting(false);
            return;
        }

        if (!userAddress) {
            console.warn("[Consultation] Wallet address missing during save attempt.");
            bootStage = 'PROVIDER INIT';
            emitBootFailure(bootStage, new Error('Wallet address missing during consultation bootstrap'), {
                providerAvailable: !!provider,
                signerAddress: signer?.address || null,
                contractAddress: import.meta.env.VITE_FORWARDER_ADDRESS || null,
            });
            setIsSubmitting(false);
            return;
        }

        console.log("[Consultation] Signer status:", signer ? "Valid" : "Null");

        let activeContracts = medicalRecords;
        let activeSigner = signer;

        console.log("[Consultation] Initial state - medicalRecords:", !!medicalRecords, "signer:", !!signer);

        // Emergency Re-initialization for page refreshes
        try {
            if (!activeContracts || !activeSigner) {
            console.log("[Consultation] Blockchain context missing, attempting re-initialization...");
            bootStage = 'PROVIDER INIT';
            emitBootLog('PROVIDER INIT', {
                providerAvailable: !!provider,
                signerAddress: await resolveSignerAddress(activeSigner),
                contractAddress: import.meta.env.VITE_FORWARDER_ADDRESS || null,
                medicalRecordsReady: !!activeContracts,
                signerReady: !!activeSigner,
            });
            const connection = await ensureConnection({ timeoutMs: 15000 });
            if (connection && connection.provider && connection.medicalRecords && connection.signer && connection.chainId) {
                activeContracts = connection.medicalRecords;
                activeSigner = connection.signer;
                console.log("[Consultation] Re-initialization successful. medicalRecords:", !!activeContracts);
                bootStage = 'SIGNER READY';
                emitBootLog('SIGNER READY', {
                    providerAvailable: !!provider,
                    signerAddress: await resolveSignerAddress(activeSigner),
                    contractAddress: activeContracts?.target || null,
                    chainId: connection.chainId,
                });
            } else {
                emitBootFailure('PROVIDER INIT', new Error('ensureConnection() returned no signer or contract'), {
                    providerAvailable: !!provider,
                    signerAddress: signer?.address || null,
                    contractAddress: import.meta.env.VITE_FORWARDER_ADDRESS || null,
                    medicalRecordsReady: !!connection?.medicalRecords,
                    signerReady: !!connection?.signer,
                });
                const timeoutMessage = 'Wallet initialization timeout';
                setError(timeoutMessage);
                alert(timeoutMessage);
                setIsSubmitting(false);
                return;
            }
        }
        } catch (connectionErr) {
            if (connectionErr?.message === 'Wallet initialization timeout') {
                emitBootFailure('PROVIDER INIT', connectionErr, {
                    providerAvailable: !!provider,
                    signerAddress: signer?.address || null,
                    contractAddress: import.meta.env.VITE_FORWARDER_ADDRESS || null,
                });
                setError('Wallet initialization timeout');
                alert('Wallet initialization timeout');
                setIsSubmitting(false);
                return;
            }

            throw connectionErr;
        }

        // Final assertion: contract must be valid before proceeding
        if (!activeContracts || typeof activeContracts.createMedicalRecord !== 'function') {
            console.error("[Consultation] FATAL: medicalRecords contract is invalid.", {
                activeContracts,
                type: typeof activeContracts,
                hasCreateMethod: activeContracts ? typeof activeContracts.createMedicalRecord : 'N/A'
            });
            alert(t('consultation.messages.smart_contract_unavailable'));
            setIsSubmitting(false);
            return;
        }

        console.log("[Consultation] Contract verified. createMedicalRecord:", typeof activeContracts.createMedicalRecord);

        try {
            setSaving(true);
            setError(null);

            // 1. Prepare Data for Encryption
            const clinicalData = {
                diagnosis: formData.diagnosis,
                prescription: formData.prescription,
                notes: formData.notes,
                doctorName: userInfo?.name,
                doctorSpecialization: userInfo?.specialization || t('consultation.defaults.medical_specialist'),
                clinicId: appointment?.hospitalId || t('consultation.defaults.clinic_id'),
                visitDate: new Date().toISOString(),
                appointmentId: appointment?.id || appointmentId
            };

            // 2. Encrypt & Upload to IPFS
            const uploadResult = await uploadSecureRecord({
                data: clinicalData,
                pinataJwt: import.meta.env.VITE_PINATA_JWT,
                targetPatientProfileId: patient?.userId
            });

            console.log("[Consultation] IPFS Upload Success:", uploadResult.ipfsCid);

            // 3. --- Gasless Blockchain Flow (Meta-Transaction) ---
            const recordId = ethers.id((appointment?.id || appointmentId) + Date.now());
            const patientIdHash = ethers.id(patient?.userId);

            const encryptionHash = uploadResult.encryptionHash &&
                uploadResult.encryptionHash.startsWith('0x') &&
                uploadResult.encryptionHash.length === 66
                ? uploadResult.encryptionHash
                : ethers.keccak256(ethers.toUtf8Bytes(uploadResult.encryptionHash));

            console.log("[Consultation] Preparing Gasless Transaction...");

            // Get Forwarder Address from environment (must match the deployed contract)
            const forwarderAddress = import.meta.env.VITE_FORWARDER_ADDRESS;
            if (!forwarderAddress) throw new Error("VITE_FORWARDER_ADDRESS not configured");

            bootStage = 'ABI LOAD';
            const ForwarderABI = (await import('../abis/MediChainForwarder.json')).default;
            const MedicalRecordsABI = (await import('../abis/MedicalRecords.json')).default;

            const readProvider = provider || new ethers.JsonRpcProvider('http://127.0.0.1:8545');
            const network = await readProvider.getNetwork();
            const chainId = Number(network.chainId);
            const CONTRACT_ADDRESSES = (await import('../contract-addresses.json')).default;
            const resolvedForwarder = forwarderAddress || CONTRACT_ADDRESSES.forwarder || null;
            const resolvedMedicalRecords = CONTRACT_ADDRESSES.medicalRecords || null;
            const forwarderCode = resolvedForwarder ? await readProvider.getCode(resolvedForwarder) : '0x';
            const medicalRecordsCode = resolvedMedicalRecords ? await readProvider.getCode(resolvedMedicalRecords) : '0x';

            emitBootLog('ABI LOAD', {
                providerAvailable: !!readProvider,
                signerAddress: await resolveSignerAddress(activeSigner),
                chainId,
                contractAddress: resolvedForwarder,
                forwarderAbiEntries: ForwarderABI?.abi?.length ?? 0,
                medicalRecordsAbiEntries: MedicalRecordsABI?.abi?.length ?? 0,
                staleAbi: (ForwarderABI?.abi?.length ?? 0) === 0 || (MedicalRecordsABI?.abi?.length ?? 0) === 0,
            });

            emitBootLog('CHAIN VALIDATION', {
                providerAvailable: !!readProvider,
                signerAddress: await resolveSignerAddress(activeSigner),
                chainId,
                contractAddress: resolvedForwarder,
                expectedHardhatChainId: 31337,
                chainMatchesHardhat: chainId === 31337,
                staleDeploymentJson: forwarderCode === '0x' || medicalRecordsCode === '0x',
                contractCode: {
                    forwarder: forwarderCode !== '0x',
                    medicalRecords: medicalRecordsCode !== '0x',
                },
                resolvedAddresses: {
                    forwarder: resolvedForwarder,
                    medicalRecords: resolvedMedicalRecords,
                },
            });

            emitBootLog('CONTRACT INIT', {
                providerAvailable: !!readProvider,
                signerAddress: await resolveSignerAddress(activeSigner),
                chainId,
                contractAddress: resolvedForwarder,
                contractReady: forwarderCode !== '0x' && medicalRecordsCode !== '0x',
            });

            // Get Nonce from Forwarder Contract
            // Use the static provider (Hardhat RPC) for on-chain reads, NOT the Web3Auth signer's provider
            bootStage = 'NONCE FETCH';
            const forwarder = new ethers.Contract(forwarderAddress, ForwarderABI.abi, readProvider);
            emitBootLog('NONCE FETCH', {
                providerAvailable: !!readProvider,
                signerAddress: userAddress || null,
                chainId,
                contractAddress: forwarderAddress,
            });
            const nonce = await forwarder.nonces(userAddress);
            emitBootLog('NONCE FETCH', {
                providerAvailable: !!readProvider,
                signerAddress: userAddress || null,
                chainId,
                contractAddress: forwarderAddress,
                nonce: nonce?.toString?.() || String(nonce),
            });

            // Encode Function Call
            const iface = new ethers.Interface(MedicalRecordsABI.abi);
            const data = iface.encodeFunctionData('createMedicalRecord', [
                recordId,
                patientIdHash,
                uploadResult.ipfsCid,
                encryptionHash
            ]);

            // Construct EIP-712 Request — use static provider for correct chain ID
            const domain = {
                name: 'MediChainForwarder',
                version: '1',
                chainId: chainId,
                verifyingContract: forwarderAddress
            };

            const types = {
                ForwardRequest: [
                    { name: 'from', type: 'address' },
                    { name: 'to', type: 'address' },
                    { name: 'value', type: 'uint256' },
                    { name: 'gas', type: 'uint256' },
                    { name: 'nonce', type: 'uint256' },
                    { name: 'deadline', type: 'uint48' },
                    { name: 'data', type: 'bytes' },
                ],
            };
            const request = {
                from: ethers.getAddress(userAddress),
                to: ethers.getAddress(CONTRACT_ADDRESSES.medicalRecords),
                value: 0n,
                gas: 500000n,
                nonce: nonce,
                deadline: Math.floor(Date.now() / 1000) + 7200, // 2 hours buffer
                data: data
            };

            // Doctor signs the request (Free for the doctor)
            console.log("[Consultation] Requesting doctor signature for meta-tx...");
            console.log("[DEBUG] Domain:", domain);
            console.log("[DEBUG] Request:", JSON.stringify(request, (key, value) => typeof value === 'bigint' ? value.toString() : value));
            console.log("[DEBUG] Data Hash:", ethers.keccak256(data));

            const signature = await signer.signTypedData(domain, types, request);
            console.log("[DEBUG] Signature:", signature);
            bootStage = 'RELAYER READY';
            emitBootLog('RELAYER READY', {
                providerAvailable: !!readProvider,
                signerAddress: await resolveSignerAddress(activeSigner),
                chainId,
                contractAddress: forwarderAddress,
                nonce: nonce?.toString?.() || String(nonce),
            });

            // 4. Save record to backend (Relayer executes on-chain)
            console.log("[Consultation] Sending data + signature to Hospital Relayer...");

            // FIX 1: Always use patientProfileId (User.id) as canonical patient identifier
            const canonicalPatientId = patient?.userId || patient?.id;

            // FIX 3: Map keys from uploadSecureRecord to accessKeys for RecordAccess population
            const accessKeys = uploadResult.keys
                ?.filter(k => k.userId && k.userId !== 'SELF')
                .map(k => ({
                    userId: k.userId === canonicalPatientId ? canonicalPatientId : k.userId,
                    encryptedKey: k.encryptedKey
                })) || [];

            // Ensure at least patient has access
            if (canonicalPatientId && !accessKeys.find(k => k.userId === canonicalPatientId)) {
                const patientKey = uploadResult.keys?.find(k => k.userId === 'SELF' || k.userId === canonicalPatientId);
                if (patientKey) {
                    accessKeys.push({ userId: canonicalPatientId, encryptedKey: patientKey.encryptedKey });
                }
            }

            const res = await api.post('/records', {
                patientProfileId: canonicalPatientId, // FIX 1: canonical User.id
                patientId: canonicalPatientId,         // fallback
                ipfsCid: uploadResult.ipfsCid,
                encryptionHash: encryptionHash,
                recordId: recordId,
                patientIdHash: patientIdHash,
                signature: signature,
                nonce: nonce.toString(),
                deadline: request.deadline,
                accessKeys: accessKeys,          // FIX 3: now populated from uploadSecureRecord
                metadata: {
                    diagnosis: formData.diagnosis,
                    prescription: formData.prescription,
                    notes: formData.notes,
                    visitDate: new Date().toISOString(),
                    appointmentId: appointment?.id || appointmentId
                }
            });

            // Check if blockchain sync started successfully
            const syncResult = res?.data?.sync;
            if (!syncResult || !syncResult.success) {
                console.error("[Consultation] ❌ Blockchain sync failed to start:", syncResult);
                const errorMsg = syncResult?.error || "Blockchain sync failed. Record saved locally but NOT synced to blockchain.";
                setError(errorMsg);
                toast.error(`⚠️ Sync Failed: ${errorMsg}`);
                setSaving(false);
                setIsSubmitting(false);
                return;
            }

            console.log("[Consultation] ✅ Record saved & blockchain sync started. txId:", syncResult.txId);
            toast.success(`✅ Record saved & syncing to blockchain (txId: ${syncResult.txId})`);

            // Only mark appointment complete if sync started successfully
            await api.put(`/appointments/${appointmentId}/complete`);
            console.log("[Consultation] ✅ Appointment marked complete.");

            alert("Record saved and syncing to blockchain...");
            navigate('/doctor');
        } catch (err) {
            console.error("Failed to save and mint record:", err);
            emitBootFailure(bootStage, err, {
                providerAvailable: !!provider,
                signerAddress: signer?.address || null,
                contractAddress: import.meta.env.VITE_FORWARDER_ADDRESS || null,
            });
            setError(err.message || t('consultation.messages.secure_save_error'));
        } finally {
            setSaving(false);
            setIsSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <div className="text-center">
                    <div className="w-16 h-16 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                    <p className="text-slate-500 font-medium animate-pulse">{t('consultation.loading.initializing_context')}</p>
                </div>
            </div>
        );
    }

    // if (error) { ... } removed to keep Header visible


    return (
        <div className="min-h-screen bg-slate-50/50 pb-20 animate-fade-in">
            {/* Top Navigation */}
            <div className="bg-white border-b border-slate-200 sticky top-0 z-10 shadow-sm">
                <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => navigate('/doctor')}
                            className="p-2 hover:bg-slate-100 rounded-full transition-colors text-slate-500"
                        >
                            <ChevronLeft size={20} />
                        </button>
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-indigo-600 text-white rounded-xl shadow-lg shadow-indigo-100">
                                <Stethoscope size={24} />
                            </div>
                            <div>
                                <h1 className="text-xl font-bold text-slate-900">{t('consultation.header.active_consultation')}</h1>
                                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{t('consultation.header.session_id')}: {appointmentId.substring(0, 8)}</p>
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className="hidden md:flex flex-col items-end text-end border-e pe-4 border-slate-200 me-2">
                            <span className="text-sm font-bold text-slate-800">{t('consultation.common.doctor_prefix', { name: localStorage.getItem('userName') || t('consultation.defaults.specialist') })}</span>
                            <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest leading-none">{t('consultation.header.on_chain_verified')}</span>
                        </div>
                        <button
                            onClick={() => setIsRequestModalOpen(true)}
                            type="button"
                            className="btn-secondary flex items-center gap-2 py-2.5 me-3 text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-slate-200 font-medium rounded-lg text-sm px-5 dark:bg-gray-800 dark:text-white dark:border-gray-600 dark:hover:bg-gray-700 dark:hover:border-gray-600 dark:focus:ring-gray-700"
                        >
                            <CalendarPlus size={18} />
                            {t('consultation.actions.request_followup') || 'Request Follow-up'}
                        </button>
                        <button
                            form="consultation-form"
                            type="submit"
                            disabled={consultationOp.isLoading || !!error || !patient}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-2.5 px-5 rounded-lg flex items-center justify-center gap-2"
                        >
                            {consultationOp.isLoading ? (
                                <>
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                    Minting on Blockchain...
                                </>
                            ) : (
                                <>
                                    <Save size={18} />
                                    Save & Mint Session
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-6 mt-8">
                <BlockchainLoader {...consultationOp} isVisible={consultationOp.isLoading} />
                {error ? (
                    <div className="card-premium border-red-100 text-center py-12">
                        <div className="bg-red-50 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
                            <AlertCircle className="w-10 h-10 text-red-500" />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-900 mb-2">{t('consultation.error.title') || "Consultation Error"}</h2>
                        <p className="text-red-600 mb-8 max-w-md mx-auto">{error}</p>
                        <div className="flex justify-center gap-4">
                            <button onClick={() => navigate('/doctor/patients')} className="btn-secondary">
                                {t('consultation.error.go_to_patients') || "Select Patient"}
                            </button>
                            <button onClick={() => navigate('/doctor')} className="btn-primary">
                                {t('consultation.error.back_to_dashboard')}
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                        {/* Left Column: Patient Profile & History */}
                        <div className="lg:col-span-4 space-y-6">
                            {/* Patient Identity Card */}
                            <div className="card-premium">
                                <div className="flex items-center gap-4 mb-6">
                                    <div className="w-20 h-20 bg-indigo-50 rounded-[2rem] border border-indigo-100 flex items-center justify-center text-indigo-600 font-black text-3xl shadow-inner">
                                        {patient?.name?.charAt(0) || 'P'}
                                    </div>
                                    <div>
                                        <h2 className="text-2xl font-bold text-slate-900 leading-tight">{patient?.name}</h2>
                                        <p className="text-indigo-600 font-bold text-sm tracking-tight">{patient?.status}</p>
                                        <p className="text-slate-400 text-xs font-medium">{patient?.email}</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3 mb-6">
                                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 text-center">
                                        <Droplets size={16} className="text-red-500 mx-auto mb-1" />
                                        <p className="text-[10px] text-slate-400 uppercase font-black">{t('consultation.patient_card.blood_type')}</p>
                                        <p className="font-bold text-slate-800">{patient?.bloodType || t('consultation.common.not_available')}</p>
                                    </div>
                                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 text-center">
                                        <Thermometer size={16} className="text-orange-500 mx-auto mb-1" />
                                        <p className="text-[10px] text-slate-400 uppercase font-black">{t('consultation.patient_card.status')}</p>
                                        <p className="font-bold text-slate-800">{t('consultation.patient_card.stable')}</p>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div className="flex items-center gap-3 text-slate-600">
                                        <Calendar size={16} className="text-slate-400" />
                                        <span className="text-sm">{t('consultation.patient_card.joined')}: {new Date(patient?.createdAt || Date.now()).toLocaleDateString()}</span>
                                    </div>
                                    <div className="flex items-center gap-3 text-slate-600">
                                        <Activity size={16} className="text-slate-400" />
                                        <span className="text-sm">{t('consultation.patient_card.primary_care')}: {t('consultation.patient_card.medichain_network')}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Clinical Alerts / Allergies */}
                            <div className="card-premium border-s-4 border-s-red-500">
                                <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest flex items-center gap-2 mb-4">
                                    <AlertCircle size={14} className="text-red-500" />
                                    {t('consultation.allergies.title')}
                                </h3>
                                {patient?.allergies ? (
                                    <p className="text-red-600 font-bold bg-red-50 p-4 rounded-xl border border-red-100 text-sm">
                                        {patient.allergies}
                                    </p>
                                ) : (
                                    <p className="text-slate-400 italic text-sm">{t('consultation.allergies.none_reported')}</p>
                                )}
                            </div>

                            {/* Recent History Timeline */}
                            <div className="card-premium">
                                <div className="flex items-center justify-between mb-6">
                                    <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest flex items-center gap-2">
                                        <History size={14} className="text-indigo-600" />
                                        {t('consultation.history.title')}
                                    </h3>
                                    <button
                                        onClick={() => navigate(`/doctor/records?patientProfileId=${patient?.userId}`)}
                                        className="text-[10px] font-black text-indigo-600 uppercase tracking-tighter hover:underline"
                                    >
                                        {t('consultation.history.view_full_history')}
                                    </button>
                                </div>
                                <div className="space-y-6">
                                    {[1, 2].map((_, i) => (
                                        <div key={i} className="relative ps-6 border-s-2 border-slate-100">
                                            <div className="absolute -start-[9px] top-0 w-4 h-4 bg-white border-2 border-indigo-600 rounded-full"></div>
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Jan 12, 2026</p>
                                            <p className="text-sm font-bold text-slate-800 leading-tight">{t('consultation.history.general_checkup')}</p>
                                            <p className="text-xs text-slate-500 mt-1 line-clamp-2">{t('consultation.history.sample_note')}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Right Column: Actual Form */}
                        <div className="lg:col-span-8">
                            <div className="card-premium h-full">
                                <div className="flex items-center gap-3 mb-8">
                                    <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl">
                                        <FileText size={24} />
                                    </div>
                                    <h2 className="text-2xl font-bold text-slate-900 tracking-tight">{t('consultation.form.findings_title')}</h2>
                                </div>

                                <form id="consultation-form" onSubmit={handleSaveRecord} className="space-y-8">
                                    {/* Diagnosis Section */}
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <label className="text-xs font-black text-slate-600 dark:text-gray-300 uppercase tracking-widest ms-1">{t('consultation.form.diagnosis_label')}</label>
                                            <span className="text-[10px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-bold">{t('consultation.form.required')}</span>
                                        </div>
                                        <textarea
                                            required
                                            value={formData.diagnosis}
                                            onChange={(e) => setFormData({ ...formData, diagnosis: e.target.value })}
                                            className="w-full px-4 py-4 min-h-[120px] rounded-xl border border-gray-300 bg-white text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder-gray-500 dark:focus:border-indigo-400 dark:focus:ring-indigo-500/40 transition-all duration-300 outline-none"
                                            placeholder={t('consultation.form.diagnosis_placeholder')}
                                        ></textarea>
                                    </div>

                                    {/* Prescription Section */}
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <label className="text-xs font-black text-slate-600 dark:text-gray-300 uppercase tracking-widest ms-1">{t('consultation.form.prescription_label')}</label>
                                            <span className="text-[10px] bg-slate-50 text-slate-400 px-2 py-0.5 rounded-full font-bold">{t('consultation.form.optional')}</span>
                                        </div>
                                        <textarea
                                            value={formData.prescription}
                                            onChange={(e) => setFormData({ ...formData, prescription: e.target.value })}
                                            className="w-full px-4 py-4 min-h-[120px] rounded-xl border border-gray-300 bg-white text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder-gray-500 dark:focus:border-indigo-400 dark:focus:ring-indigo-500/40 transition-all duration-300 outline-none"
                                            placeholder={t('consultation.form.prescription_placeholder')}
                                        ></textarea>
                                    </div>

                                    {/* Clinical Notes Section */}
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <label className="text-xs font-black text-slate-600 dark:text-gray-300 uppercase tracking-widest ms-1">{t('consultation.form.notes_label')}</label>
                                            <span className="text-[10px] bg-slate-50 text-slate-400 px-2 py-0.5 rounded-full font-bold">{t('consultation.form.optional')}</span>
                                        </div>
                                        <textarea
                                            value={formData.notes}
                                            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                                            className="w-full px-4 py-4 min-h-[150px] rounded-xl border border-gray-300 bg-white text-gray-900 placeholder-gray-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-200 dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder-gray-500 dark:focus:border-indigo-400 dark:focus:ring-indigo-500/40 transition-all duration-300 outline-none"
                                            placeholder={t('consultation.form.notes_placeholder')}
                                        ></textarea>
                                    </div>

                                    {/* Privacy Notice */}
                                    <div className="bg-indigo-50/50 rounded-2xl p-6 border border-indigo-100/50 flex gap-4">
                                        <CheckCircle2 className="text-indigo-600 shrink-0 mt-1" size={20} />
                                        <div>
                                            <h4 className="text-sm font-bold text-indigo-900">{t('consultation.privacy.title')}</h4>
                                            <p className="text-xs text-indigo-600/80 mt-1 leading-relaxed">
                                                {t('consultation.privacy.description_prefix')} <strong>{t('consultation.privacy.description_emphasis')}</strong>. {t('consultation.privacy.description_suffix')}
                                            </p>
                                        </div>
                                    </div>
                                </form>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* ─── APPOINTMENT REQUEST MODAL ─────────────────────────────── */}
            {isRequestModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
                    <div className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden border border-slate-100">
                        {/* Modal Header */}
                        <div className="p-8 pb-0 flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <div className="p-4 bg-amber-50 text-amber-600 rounded-2xl">
                                    <CalendarPlus size={28} />
                                </div>
                                <div>
                                    <h3 className="text-2xl font-black text-slate-900 tracking-tight">Request Follow-up</h3>
                                    <p className="text-slate-500 font-medium text-sm">Task for Assistant</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setIsRequestModalOpen(false)}
                                className="p-3 text-slate-400 hover:text-slate-900 hover:bg-slate-50 rounded-2xl transition-all"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <div className="p-8 space-y-6">
                            {/* Reason */}
                            <div className="space-y-2">
                                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">
                                    Reason / Clinical Notes *
                                </label>
                                <textarea
                                    className="input-premium min-h-[100px]"
                                    placeholder="Need follow-up for blood pressure check..."
                                    value={requestForm.notes}
                                    onChange={(e) => setRequestForm({ ...requestForm, notes: e.target.value })}
                                    autoFocus
                                />
                            </div>

                            {/* Priority + Timeframe Row */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Priority</label>
                                    <select
                                        className="input-premium py-3 appearance-none bg-white"
                                        value={requestForm.priority}
                                        onChange={(e) => setRequestForm({ ...requestForm, priority: e.target.value })}
                                    >
                                        <option value="LOW">Low</option>
                                        <option value="NORMAL">Normal</option>
                                        <option value="URGENT">Urgent</option>
                                        <option value="CRITICAL">Critical</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Timeframe</label>
                                    <select
                                        className="input-premium py-3 appearance-none bg-white"
                                        value={requestForm.timeframe}
                                        onChange={(e) => setRequestForm({ ...requestForm, timeframe: e.target.value })}
                                    >
                                        <option value="ASAP">ASAP</option>
                                        <option value="3_DAYS">Within 3 Days</option>
                                        <option value="1_WEEK">Within 1 Week</option>
                                        <option value="2_WEEKS">Within 2 Weeks</option>
                                        <option value="1_MONTH">Within 1 Month</option>
                                    </select>
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="flex gap-4 pt-4 border-t border-slate-100">
                                <button
                                    onClick={() => setIsRequestModalOpen(false)}
                                    disabled={requestSubmitting}
                                    className="flex-1 py-3.5 rounded-2xl bg-white border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-all active:scale-95"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleRequestSubmit}
                                    disabled={requestSubmitting || !requestForm.notes.trim()}
                                    className="flex-1 py-3.5 rounded-2xl bg-indigo-600 text-white font-black shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    {requestSubmitting ? (
                                        <><Loader2 className="animate-spin" size={18} /> Sending...</>
                                    ) : (
                                        'Send Request'
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ConsultationPage;
