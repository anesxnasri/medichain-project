import { useState } from 'react';
import { Lock, Unlock, Eye, FileText, CheckCircle2, AlertCircle, Loader2, ShieldCheck, Stethoscope, Pill, ScrollText, Calendar, Clock } from 'lucide-react';
import { fetchFromIPFS } from '../utils/ipfs';
import { decryptRecord } from '../utils/recordManager';
import { formatDate, formatTime } from '../utils/constants';

const MedicalRecordCard = ({
    recordId,
    ipfsCid,
    timestamp,
    doctorName,
    userPrivateKey
}) => {
    // States: 'LOCKED', 'FETCHING', 'DECRYPTING', 'VISIBLE', 'ERROR'
    const [status, setStatus] = useState('LOCKED');
    const [decryptedData, setDecryptedData] = useState(null);
    const [error, setError] = useState(null);

    const handleDecrypt = async () => {
        if (!userPrivateKey) {
            setError("Decryption Key Missing. Please reconnect your wallet.");
            return;
        }

        try {
            setStatus('FETCHING');
            setError(null);

            // 1. Fetch Encrypted Envelope from IPFS
            const envelope = await fetchFromIPFS(ipfsCid);

            setStatus('DECRYPTING');

            // 2. Decrypt Content locally
            const sensitiveData = await decryptRecord(envelope, userPrivateKey);

            setDecryptedData({
                ...sensitiveData,
                metadata: envelope.metadata // Keep metadata if needed
            });

            setStatus('VISIBLE');
        } catch (err) {
            console.error("Decryption failed:", err);
            setError(err.message || "Failed to decrypt record. Access Denied or Invalid Key.");
            setStatus('ERROR');
        }
    };

    // --- RENDER STATES ---

    if (status === 'LOCKED' || status === 'FETCHING' || status === 'DECRYPTING' || status === 'ERROR') {
        const isLoading = status === 'FETCHING' || status === 'DECRYPTING';

        return (
            <div className="card-premium group relative overflow-hidden transition-all hover:shadow-lg hover:border-indigo-100">
                {/* Status Indicator Stripe */}
                <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${status === 'ERROR' ? 'bg-red-500' : 'bg-slate-300 group-hover:bg-indigo-500'} transition-colors`} />

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pl-4">
                    {/* Header Info */}
                    <div className="flex items-start gap-4">
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${status === 'ERROR' ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-500 group-hover:bg-indigo-50 group-hover:text-indigo-600'} transition-colors`}>
                            {status === 'ERROR' ? <AlertCircle size={24} /> : <Lock size={24} />}
                        </div>
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <h3 className="font-bold text-slate-900 text-lg">Encrypted Medical Record</h3>
                                <span className="px-2 py-0.5 bg-slate-100 text-slate-500 text-[10px] font-bold uppercase rounded-full tracking-wider">
                                    {recordId?.substring(0, 8)}...
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
                                <span className="flex items-center gap-1.5">
                                    <Stethoscope size={14} className="text-indigo-500" />
                                    Dr. {doctorName || 'Unknown'}
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <Calendar size={14} />
                                    {formatDate(timestamp)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Action Button */}
                    <div className="flex flex-col items-end gap-2">
                        {status === 'ERROR' && (
                            <span className="text-xs text-red-500 font-medium bg-red-50 px-2 py-1 rounded">
                                {error}
                            </span>
                        )}

                        <button
                            onClick={handleDecrypt}
                            disabled={isLoading}
                            className={`btn-secondary min-w-[160px] flex items-center justify-center gap-2 ${status === 'ERROR' ? 'border-red-200 text-red-600 hover:bg-red-50' : ''}`}
                        >
                            {isLoading ? (
                                <>
                                    <Loader2 size={16} className="animate-spin" />
                                    {status === 'FETCHING' ? 'Fetching IPFS...' : 'Decrypting...'}
                                </>
                            ) : (
                                <>
                                    {status === 'ERROR' ? <Unlock size={16} /> : <Eye size={16} />}
                                    {status === 'ERROR' ? 'Retry Decryption' : 'Decrypt & View'}
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // --- VISIBLE STATE ---

    return (
        <div className="card-premium border-emerald-500/20 shadow-emerald-500/5 animate-fade-in relative overflow-hidden">
            {/* Success Stripe */}
            <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-emerald-500" />

            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-2 pl-4 border-b border-slate-100 pb-4 mb-6">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center shrink-0">
                        <FileText size={24} />
                    </div>
                    <div>
                        <h3 className="font-bold text-slate-900 text-lg">Clinical Consultation Findings</h3>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 mt-1">
                            <span className="flex items-center gap-1.5 text-slate-900 font-medium">
                                <Stethoscope size={14} className="text-indigo-500" />
                                Dr. {decryptedData.doctorName}
                            </span>
                            <span className="text-slate-300">|</span>
                            <span className="flex items-center gap-1.5">
                                <Calendar size={14} />
                                {new Date(decryptedData.visitDate).toLocaleDateString()}
                            </span>
                            <span className="text-slate-300">|</span>
                            <span className="flex items-center gap-1.5 text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full text-xs font-bold">
                                <ShieldCheck size={12} />
                                Verified On-Chain
                            </span>
                        </div>
                    </div>
                </div>

                <button
                    onClick={() => setStatus('LOCKED')}
                    className="text-slate-400 hover:text-slate-800 p-2 hover:bg-slate-100 rounded-lg transition-colors text-sm font-medium flex items-center gap-2"
                >
                    <Lock size={14} />
                    Lock Record
                </button>
            </div>

            {/* Content Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pl-4">
                {/* Diagnosis */}
                <div className="col-span-1 md:col-span-2 space-y-2">
                    <h4 className="flex items-center gap-2 text-sm font-bold text-slate-800 uppercase tracking-wider">
                        <CheckCircle2 size={16} className="text-emerald-500" />
                        Diagnosis
                    </h4>
                    <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl text-slate-800 leading-relaxed font-medium">
                        {decryptedData.diagnosis}
                    </div>
                </div>

                {/* Prescription */}
                <div className="space-y-2">
                    <h4 className="flex items-center gap-2 text-sm font-bold text-slate-800 uppercase tracking-wider">
                        <Pill size={16} className="text-blue-500" />
                        Prescription
                    </h4>
                    <div className="p-4 bg-blue-50/50 border border-blue-100 rounded-xl text-slate-800 whitespace-pre-wrap text-sm leading-relaxed h-full">
                        {decryptedData.prescription || "No medications prescribed."}
                    </div>
                </div>

                {/* Clinical Notes */}
                <div className="space-y-2">
                    <h4 className="flex items-center gap-2 text-sm font-bold text-slate-800 uppercase tracking-wider">
                        <ScrollText size={16} className="text-amber-500" />
                        Clinical Notes
                    </h4>
                    <div className="p-4 bg-amber-50/50 border border-amber-100 rounded-xl text-slate-800 whitespace-pre-wrap text-sm leading-relaxed h-full italic">
                        {decryptedData.notes || "No additional notes."}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MedicalRecordCard;
