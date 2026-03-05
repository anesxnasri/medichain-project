import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    FileText,
    Calendar,
    Eye,
    Stethoscope,
    Lock,
    ShieldCheck,
    Loader2,
    AlertCircle,
    Search,
    Clock,
    ShieldAlert
} from 'lucide-react';
import api from '../../utils/api';
import { useWeb3 } from '../../contexts/Web3Context';
import { ROLES } from '../../utils/constants';
import { decryptRecord } from '../../utils/recordManager';
import { fetchFromIPFS } from '../../utils/ipfs';
import { sendGaslessTransaction } from '../../utils/gasless';
import { useTranslation } from 'react-i18next';
import EmergencyAccessModal from '../../components/EmergencyAccessModal';

const MedicalRecords = () => {
    const { t } = useTranslation();
    const { userInfo, provider, web3authProvider, signer, medicalRecords, account, userRole } = useWeb3();
    const [searchParams] = useSearchParams();
    const patientId = searchParams.get('patientId');

    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [decryptingId, setDecryptingId] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');

    // --- Break Glass State ---
    const [hasAccess, setHasAccess] = useState(true);
    const [isEmergencyModalOpen, setIsEmergencyModalOpen] = useState(false);
    const [isBreaking, setIsBreaking] = useState(false);
    const [patientInfo, setPatientInfo] = useState(null);

    // --- Access Management State ---
    const [isSigning, setIsSigning] = useState(false);
    const [accessMessage, setAccessMessage] = useState({ type: '', text: '' });
    const [authorizedDoctors, setAuthorizedDoctors] = useState([]);
    const [newDoctorAddress, setNewDoctorAddress] = useState('');

    const fetchRecords = useCallback(async () => {
        try {
            setLoading(true);

            // 1. Fetch Patient Info if we are viewing as a doctor
            let currentPatientAddress = account;
            if (patientId && userRole === ROLES.DOCTOR) {
                const pResponse = await api.get(`/doctors/patient/${patientId}`);
                setPatientInfo(pResponse.data);
                currentPatientAddress = pResponse.data.walletAddress;

                // 2. Check On-Chain Access
                if (medicalRecords && currentPatientAddress) {
                    try {
                        const access = await medicalRecords.hasAccess(account, currentPatientAddress);
                        setHasAccess(access);
                        if (!access) {
                            setLoading(false);
                            return; // Don't fetch records if no access
                        }
                    } catch (e) {
                        console.error("Error checking access:", e);
                    }
                }
            }

            // 3. Fetch Records
            const endpoint = patientId ? `/records/patient/${patientId}` : '/records';
            const response = await api.get(endpoint);
            setRecords(response.data || []);
            setHasAccess(true); // If we successfully fetched from backend, assume access for now (or backend handles it)

        } catch (err) {
            console.error("Error fetching medical records:", err);
            if (err.response?.status === 403) {
                setHasAccess(false);
            }
        } finally {
            setLoading(false);
        }
    }, [patientId, userRole, account, medicalRecords]);

    useEffect(() => {
        fetchRecords();
    }, [fetchRecords]);

    const handleBreakGlass = async (reason) => {
        if (!reason?.trim()) {
            alert(t('shared_ui.emergency_access.reason_required'));
            return;
        }

        try {
            setIsBreaking(true);
            console.log("[BreakGlass] Initiating emergency override for patient:", patientInfo.walletAddress);

            // 1. Call Smart Contract via Gasless Relayer (user has no ETH)
            const txHash = await sendGaslessTransaction(
                signer,
                medicalRecords,
                'breakGlass',
                [patientInfo.walletAddress, reason]
            );

            console.log("[BreakGlass] Transaction confirmed:", txHash);

            // 2. Refresh UI
            setIsEmergencyModalOpen(false);
            await fetchRecords(); // Re-fetch access status and records

            alert(t('shared_ui.emergency_access.granted'));
        } catch (err) {
            console.error("Failed to break glass:", err);
            alert(`${t('shared_ui.emergency_access.failed')}: ${err.message || t('shared_ui.common.unknown_error')}`);
        } finally {
            setIsBreaking(false);
        }
    };

    const handleGrantAccess = async (doctorAddress) => {
        if (!doctorAddress) return;
        try {
            setIsSigning(true);
            setAccessMessage({ type: 'info', text: t('shared_ui.loading.signing') });

            const success = await sendGaslessTransaction(
                signer,
                medicalRecords,
                'grantAccess',
                [doctorAddress]
            );

            if (success) {
                setAccessMessage({ type: 'success', text: t('shared_ui.modals.access.grant_success') });
                await fetchRecords();
            }
        } catch (err) {
            console.error("Failed to grant access:", err);
            setAccessMessage({ type: 'error', text: `${t('shared_ui.modals.access.grant_failed')}: ${err.message || t('shared_ui.common.unknown_error')}` });
        } finally {
            setIsSigning(false);
        }
    };

    const handleRevokeAccess = async (doctorAddress) => {
        if (!doctorAddress) return;
        try {
            setIsSigning(true);
            setAccessMessage({ type: 'info', text: t('shared_ui.loading.signing') });

            const success = await sendGaslessTransaction(
                signer,
                medicalRecords,
                'revokeAccess',
                [doctorAddress]
            );

            if (success) {
                setAccessMessage({ type: 'success', text: t('shared_ui.modals.access.revoke_success') });
                await fetchRecords();
            }
        } catch (err) {
            console.error("Failed to revoke access:", err);
            setAccessMessage({ type: 'error', text: `${t('shared_ui.modals.access.revoke_failed')}: ${err.message || t('shared_ui.common.unknown_error')}` });
        } finally {
            setIsSigning(false);
        }
    };

    const handleViewRecord = async (record) => {
        try {
            setDecryptingId(record.id);

            // 1. Gather ALL candidate private keys.
            //    Records may have been encrypted with the EthCrypto identity key
            //    OR the Web3Auth wallet key, depending on when the record was created
            //    and whether keys were regenerated since then.
            const roleStr = userRole !== undefined ? Object.keys(ROLES).find(k => ROLES[k] === userRole) : null;
            const storagePrivKey = roleStr === 'DOCTOR' ? 'doctor_private_key' : 'user_private_key';

            const candidateKeys = [];
            const ethCryptoKey = localStorage.getItem(storagePrivKey);
            if (ethCryptoKey) candidateKeys.push({ name: 'EthCrypto identity', key: ethCryptoKey });

            // Also try the Web3Auth wallet private key as fallback
            const walletKey = localStorage.getItem('private_key');
            if (walletKey && walletKey !== ethCryptoKey) candidateKeys.push({ name: 'Web3Auth wallet', key: walletKey });

            if (candidateKeys.length === 0) {
                throw new Error("No decryption keys found on this device. Please re-login.");
            }

            // 2. Fetch Envelope from IPFS
            console.log("[MedicalRecords] Fetching envelope from IPFS:", record.ipfsCid);
            const ipfsEnvelope = await fetchFromIPFS(record.ipfsCid);

            // 3. Try each candidate key until one works
            let decryptedData = null;
            let lastError = null;
            for (const candidate of candidateKeys) {
                try {
                    console.log(`[MedicalRecords] Trying decryption with ${candidate.name} key...`);
                    decryptedData = await decryptRecord(ipfsEnvelope, candidate.key);
                    console.log(`[MedicalRecords] ✅ Decryption succeeded with ${candidate.name} key`);
                    break;
                } catch (e) {
                    console.warn(`[MedicalRecords] ${candidate.name} key failed:`, e.message);
                    lastError = e;
                }
            }

            if (!decryptedData) {
                throw new Error(
                    "Could not decrypt this record with any available key. " +
                    "This may happen if your encryption keys were regenerated after this record was created. " +
                    "The original key pair is required for decryption."
                );
            }

            // 4. Handle Blob/File Logic
            // If the record contains a file, we usually have a URL. 
            // If it's just JSON data, we'll create a preview.
            const blob = new Blob([JSON.stringify(decryptedData, null, 2)], { type: 'application/json' });
            const fileUrl = URL.createObjectURL(blob);

            // 3. Open File safely in a new tab with an iframe for preview
            const win = window.open();
            if (win) {
                win.document.title = `Medical Record - ${record.visitDate}`;
                win.document.body.style.margin = "0";
                win.document.body.style.backgroundColor = "#f8fafc";
                win.document.write(
                    `<iframe src="${fileUrl}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100vh;" allowfullscreen></iframe>`
                );
                alert(t('medical_records.alerts.decryption_success'));
            } else {
                alert(t('medical_records.alerts.allow_popups'));
            }

        } catch (err) {
            console.error("Decryption error:", err);
            alert(`${t('medical_records.alerts.decryption_failed')}: ${err.message || t('medical_records.common.unknown_error')}`);
        } finally {
            setDecryptingId(null);
        }
    };

    const filteredRecords = records.filter(r =>
        r.doctorName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.metadata?.diagnosis?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center p-20 space-y-4">
                <Loader2 className="animate-spin text-indigo-600" size={48} />
                <p className="text-slate-500 font-bold uppercase tracking-widest text-xs animate-pulse">{t('shared_ui.loading.encrypted_vault')}</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-fade-in max-w-6xl mx-auto">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">
                        {patientInfo ? `${t('medical_records.title.patient_records')}: ${patientInfo.name}` : t('medical_records.title.my_records')}
                    </h1>
                    <p className="text-slate-500 font-medium">End-to-end encrypted clinical history</p>
                </div>

                <div className="flex items-center gap-4">
                    <div className="relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input
                            type="text"
                            placeholder="Search records or doctors..."
                            className="input-premium pl-12 py-3 w-72"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl border border-emerald-100 flex items-center gap-2">
                        <ShieldCheck size={20} />
                        <span className="text-xs font-black uppercase tracking-widest">Secure Access</span>
                    </div>
                </div>
            </div>

            {/* Access Denied Warning */}
            {!hasAccess && (
                <div className="card-premium border-red-200 bg-red-50/30 overflow-hidden relative">
                    <div className="absolute top-0 right-0 p-8 opacity-5">
                        <ShieldAlert size={120} className="text-red-600" />
                    </div>
                    <div className="relative z-10 flex flex-col md:flex-row items-center gap-8 py-4">
                        <div className="w-20 h-20 bg-red-100 rounded-3xl flex items-center justify-center text-red-600 shrink-0 shadow-lg shadow-red-100">
                            <ShieldAlert size={40} />
                        </div>
                        <div className="flex-1 text-center md:text-left">
                            <h2 className="text-2xl font-black text-slate-900 mb-2">Access Denied</h2>
                            <p className="text-slate-600 font-medium mb-4 max-w-xl">
                                You do not have permission to view this patient's medical records. If this is a life-threatening situation, you may use the emergency override.
                            </p>
                            <div className="flex flex-wrap gap-4 justify-center md:justify-start">
                                <button
                                    onClick={() => setIsEmergencyModalOpen(true)}
                                    className="px-8 py-3 bg-red-600 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-red-700 transition-all shadow-xl shadow-red-200 flex items-center gap-3 animate-pulse"
                                >
                                    🚨 Emergency Override
                                </button>
                                <button className="px-8 py-3 bg-white text-slate-600 border border-slate-200 rounded-2xl font-bold text-sm hover:bg-slate-50 transition-all">
                                    Request Permission
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Records List (Hidden if no access) */}
            <div className={`space-y-4 ${!hasAccess ? 'opacity-20 pointer-events-none grayscale' : ''}`}>
                {filteredRecords.length > 0 ? (
                    filteredRecords.map((record) => (
                        <div key={record.id} className="card-premium group hover:border-indigo-200 transition-all duration-300 overflow-hidden">
                            <div className="flex flex-col md:flex-row items-center gap-6">
                                {/* Date Column */}
                                <div className="md:w-32 flex flex-col items-center justify-center p-4 bg-slate-50 rounded-2xl border border-slate-100 group-hover:bg-indigo-50 transition-colors">
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
                                        {t('medical_records.date_label')}
                                    </span>
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
                                        {new Date(record.visitDate).toLocaleString('default', { month: 'short' })}
                                    </span>
                                    <span className="text-2xl font-black text-slate-900 leading-none">
                                        {new Date(record.visitDate).getDate()}
                                    </span>
                                    <span className="text-[10px] font-bold text-slate-500 mt-1">
                                        {new Date(record.visitDate).getFullYear()}
                                    </span>
                                </div>

                                {/* Content Column */}
                                <div className="flex-1 space-y-2">
                                    <div className="flex items-center gap-3 ltr:flex-row rtl:flex-row-reverse ltr:justify-start rtl:justify-end">
                                        <h3 className="text-xl font-black text-slate-800 tracking-tight">
                                            {record.metadata?.diagnosis || record.diagnosis || "General Consultation"}
                                        </h3>
                                        <span className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-md text-[10px] font-black uppercase tracking-widest border border-indigo-100">
                                            {record.specialization || "General"}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-6 text-sm ltr:flex-row rtl:flex-row-reverse ltr:justify-start rtl:justify-end">
                                        <div className="flex items-center gap-2 text-slate-600 font-medium">
                                            <Stethoscope size={16} className="text-indigo-500" />
                                            <span>{t('medical_records.doctor_name_label')}: {record.doctorName}</span>
                                        </div>
                                        <div className="flex items-center gap-2 text-slate-500">
                                            <Lock size={14} className="text-emerald-500" />
                                            <span className="text-xs font-bold uppercase tracking-wider">{t('medical_records.encrypted')}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Action Column */}
                                <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto mt-4 md:mt-0 ltr:sm:justify-end rtl:sm:justify-start">
                                    <button
                                        onClick={() => handleViewRecord(record)}
                                        disabled={!!decryptingId}
                                        className={`flex items-center justify-center gap-3 px-8 py-4 rounded-2xl font-black transition-all shadow-xl active:scale-95 ${decryptingId === record.id
                                            ? 'bg-amber-500 text-white shadow-amber-200 cursor-not-allowed'
                                            : 'bg-indigo-600 text-white shadow-indigo-200 hover:bg-indigo-700'
                                            }`}
                                    >
                                        {decryptingId === record.id ? (
                                            <>
                                                <Loader2 className="animate-spin" size={20} />
                                                {t('medical_records.decrypting')}
                                            </>
                                        ) : (
                                            <>
                                                <Eye size={20} />
                                                {t('medical_records.decrypt_button')}
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>

                            {/* Metadata/Notes Expansion (Optional) */}
                            {record.metadata?.notes && (
                                <div className="mt-6 pt-6 border-t border-slate-50 text-slate-500 text-sm italic">
                                    &ldquo;{record.metadata.notes}&rdquo;
                                </div>
                            )}
                        </div>
                    ))
                ) : (
                    <div className="text-center py-20 bg-white rounded-[3rem] border border-slate-100 shadow-sm">
                        <div className="w-20 h-20 bg-slate-50 rounded-3xl flex items-center justify-center mx-auto mb-6 text-slate-300">
                            <FileText size={40} />
                        </div>
                        <h3 className="text-xl font-bold text-slate-900 mb-2">No records found</h3>
                        <p className="text-slate-500">Your clinical history will appear here once medical sessions are completed.</p>
                    </div>
                )}
            </div>

            {/* Info Footer */}
            <div className="flex items-start gap-4 p-6 bg-indigo-50/50 rounded-3xl border border-indigo-100/50">
                <AlertCircle className="text-indigo-600 shrink-0" size={20} />
                <p className="text-xs font-medium text-indigo-700 leading-relaxed">
                    <strong>Zero-Knowledge Access:</strong> Your medical records are encrypted on your device before being uploaded. Only you and authorized doctors can decrypt this data. MediChain does not have access to your private keys or health data.
                </p>
            </div>

            {/* Access Management Section (Patient Only) */}
            {userRole === ROLES.PATIENT && (
                <div className="card-premium p-8">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h3 className="text-xl font-black text-slate-900 flex items-center gap-2">
                                <Lock className="text-indigo-600" />
                                {t('shared_ui.modals.access.title')}
                            </h3>
                            <p className="text-slate-500 text-sm">{t('shared_ui.modals.access.description')}</p>
                        </div>
                    </div>

                    <div className="flex gap-4">
                        <input
                            type="text"
                            placeholder={t('shared_ui.modals.access.wallet_placeholder')}
                            className="input-premium flex-1"
                            value={newDoctorAddress}
                            onChange={(e) => setNewDoctorAddress(e.target.value)}
                        />
                        <button
                            onClick={() => handleGrantAccess(newDoctorAddress)}
                            disabled={isSigning || !newDoctorAddress}
                            className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-bold text-sm hover:bg-indigo-700 transition-all disabled:opacity-50 flex items-center gap-2"
                        >
                            {isSigning ? (
                                <>
                                    <Loader2 className="animate-spin" size={16} />
                                    {t('shared_ui.loading.signing')}
                                </>
                            ) : (
                                t('shared_ui.modals.actions.grant_access')
                            )}
                        </button>
                    </div>

                    {accessMessage.text && (
                        <div className={`mt-4 p-3 rounded-xl text-sm flex items-center gap-2 ${accessMessage.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
                            }`}>
                            <AlertCircle size={16} />
                            {accessMessage.text}
                        </div>
                    )}
                </div>
            )}

            <EmergencyAccessModal
                isOpen={isEmergencyModalOpen}
                onClose={() => setIsEmergencyModalOpen(false)}
                onConfirm={handleBreakGlass}
                isLoading={isBreaking}
            />
        </div>
    );
};

export default MedicalRecords;
