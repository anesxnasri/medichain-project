import { useState, useEffect } from 'react';
import { useWeb3 } from '../../contexts/Web3Context';
import MedicalRecordCard from '../../components/MedicalRecordCard';
import { FileText, Database, Shield, Loader2, RefreshCw } from 'lucide-react';

const PatientHistory = () => {
    const { medicalRecords, account } = useWeb3();
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [decryptionKey, setDecryptionKey] = useState('');
    const [showKeyInput, setShowKeyInput] = useState(true);
    const [loadError, setLoadError] = useState(null);

    const fetchRecords = async () => {
        if (!medicalRecords || !account) return;

        try {
            setLoading(true);
            setLoadError(null);

            console.log("Fetching records for patient:", account);

            // 1. Get List of Record IDs (Bytes32 Hashes) from Blockchain
            const recordIds = await medicalRecords.getPatientRecords(account);

            if (!recordIds || recordIds.length === 0) {
                setRecords([]);
                setLoading(false);
                return;
            }

            console.log(`Found ${recordIds.length} records. Fetching metadata...`);

            // 2. Fetch Metadata for each record
            const recordPromises = recordIds.map(async (id) => {
                try {
                    const metadata = await medicalRecords.getMedicalRecord(id);
                    return {
                        id: id,
                        ipfsCid: metadata.ipfsCid || metadata[0], // Handle tuple or object return
                        encryptionHash: metadata.encryptionHash || metadata[1],
                        timestamp: Number(metadata.timestamp || metadata[2]) * 1000, // Convert to ms
                        addedBy: metadata.addedBy || metadata[3]
                    };
                } catch (err) {
                    console.error(`Failed to fetch metadata for record ${id}`, err);
                    return null;
                }
            });

            const results = await Promise.all(recordPromises);

            // Filter out failures and sort by newest first
            const validRecords = results
                .filter(r => r !== null)
                .sort((a, b) => b.timestamp - a.timestamp);

            setRecords(validRecords);
        } catch (err) {
            console.error("Error fetching patient records:", err);
            setLoadError("Failed to load records from the blockchain. Please ensure you are connected.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchRecords();
    }, [medicalRecords, account]);

    // Handle Private Key Entry (Simple Session Cache)
    const handleKeySubmit = (e) => {
        e.preventDefault();
        if (decryptionKey.length < 10) {
            alert("Please enter a valid private key.");
            return;
        }
        setShowKeyInput(false);
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] text-slate-400">
                <Loader2 size={40} className="animate-spin mb-4 text-indigo-500" />
                <p className="animate-pulse">Syncing with Blockchain...</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-fade-in pb-20">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                        <Database className="text-indigo-600" />
                        My Medical History
                    </h1>
                    <p className="text-slate-500 mt-1">
                        Secure, immutable records retrieved directly from the blockchain.
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={fetchRecords}
                        className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-full transition-colors"
                        title="Refresh Records"
                    >
                        <RefreshCw size={20} />
                    </button>
                    {!showKeyInput && (
                        <span className="px-3 py-1 bg-emerald-50 text-emerald-600 text-xs font-bold rounded-full border border-emerald-100 flex items-center gap-1">
                            <Shield size={12} /> Key Active
                        </span>
                    )}
                </div>
            </div>

            {/* Error State */}
            {loadError && (
                <div className="p-4 bg-red-50 text-red-700 rounded-xl border border-red-100 flex items-center justify-between">
                    <span>{loadError}</span>
                    <button onClick={fetchRecords} className="underline text-sm font-bold">Retry</button>
                </div>
            )}

            {/* Security Interface: Private Key Input */}
            {showKeyInput && (
                <div className="card-premium bg-slate-900 text-white border-slate-800">
                    <div className="flex items-start gap-4">
                        <div className="w-12 h-12 bg-indigo-500/20 rounded-xl flex items-center justify-center shrink-0 text-indigo-400">
                            <Shield size={24} />
                        </div>
                        <div className="flex-1">
                            <h3 className="font-bold text-lg mb-1">Decrypt Your Records</h3>
                            <p className="text-slate-400 text-sm mb-4">
                                Your records are encrypted. To view them, please enter your private key credential.
                                <span className="text-indigo-400 block mt-1 text-xs">This key is never sent to any server. It is used locally in your browser.</span>
                            </p>

                            <form onSubmit={handleKeySubmit} className="flex gap-2">
                                <input
                                    type="password"
                                    placeholder="Enter your private key (starts with 0x...)"
                                    className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-4 py-2 text-sm text-white focus:ring-2 focus:ring-indigo-500 outline-none"
                                    value={decryptionKey}
                                    onChange={(e) => setDecryptionKey(e.target.value)}
                                />
                                <button type="submit" className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg font-bold text-sm transition-colors">
                                    Unlock
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Records List */}
            <div className="space-y-6">
                {records.length === 0 ? (
                    <div className="text-center py-20 bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                        <div className="w-16 h-16 bg-white rounded-full mx-auto flex items-center justify-center shadow-sm mb-4">
                            <FileText className="text-slate-300" size={32} />
                        </div>
                        <h3 className="text-slate-900 font-bold text-lg">No Medical Records Found</h3>
                        <p className="text-slate-500 max-w-sm mx-auto mt-2">
                            You don't have any blockchain records yet. Once a doctor mints a diagnosis, it will appear here instantly.
                        </p>
                    </div>
                ) : (
                    records.map((record) => (
                        <MedicalRecordCard
                            key={record.id}
                            recordId={record.id}
                            ipfsCid={record.ipfsCid}
                            timestamp={record.timestamp}
                            doctorName={record.addedBy ? `${record.addedBy.substring(0, 6)}...` : 'Unknown'}
                            userPrivateKey={showKeyInput ? null : decryptionKey}
                        />
                    ))
                )}
            </div>
        </div>
    );
};

export default PatientHistory;
