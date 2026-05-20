import { useState } from 'react';
import { useWeb3 } from '../contexts/Web3Context';
import { getPendingCredentials } from '../utils/api';
import { Lock, Key, User, AlertCircle, CheckCircle, Copy, Download, Shield } from 'lucide-react';
import Navbar from '../components/Navbar';
import CryptoJS from 'crypto-js';

// Legacy password-based decryption for pending credentials only
const decryptWithAES = (encryptedData, aesKey) => {
    const decrypted = CryptoJS.AES.decrypt(encryptedData.content, CryptoJS.enc.Hex.parse(aesKey), {
        iv: CryptoJS.enc.Hex.parse(encryptedData.iv),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
    });
    return decrypted.toString(CryptoJS.enc.Utf8);
};

const ClaimAccount = () => {
    const { isLoading: web3Loading } = useWeb3();
    const [step, setStep] = useState(1); // 1: Enter ID/Code, 2: Show Credentials
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [form, setForm] = useState({ nationalId: '', activationCode: '' });
    const [credentials, setCredentials] = useState(null);

    const handleFetchCredentials = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            const idHash = CryptoJS.SHA256(form.nationalId).toString();
            const data = await getPendingCredentials(idHash);

            // Decrypt the private key using the activation code
            const encryptedObj = JSON.parse(data.encryptedPrivateKey);
            const privateKey = decryptWithAES(encryptedObj, form.activationCode);

            if (!privateKey.startsWith('0x')) {
                throw new Error('Invalid activation code or corrupted data');
            }

            setCredentials({
                fullName: data.fullName,
                privateKey: privateKey
            });
            setStep(2);
        } catch (err) {
            console.error(err);
            setError('Failed to retrieve credentials. Please check your ID and Activation Code.');
        } finally {
            setLoading(false);
        }
    };

    const copyToClipboard = (text) => {
        navigator.clipboard.writeText(text);
    };

    return (
        <div className="min-h-screen pt-32 pb-12 px-4 flex items-center justify-center bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
            <Navbar />
            <div className="max-w-md w-full">
                {step === 1 ? (
                    <div className="card-premium fade-in">
                        <div className="w-20 h-20 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-6 dark:bg-indigo-900/10 dark:text-indigo-300">
                            <Lock size={40} />
                        </div>
                        <h2 className="text-3xl font-bold text-slate-900 dark:text-slate-100 text-center mb-2">Claim Your Account</h2>
                        <p className="text-slate-600 dark:text-slate-400 text-center mb-8">Enter your details to retrieve your secure medical wallet credentials.</p>

                        <form onSubmit={handleFetchCredentials} className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 ml-1">National ID</label>
                                <input
                                    type="text"
                                    required
                                    className="input-premium"
                                    placeholder="Enter your ID"
                                    value={form.nationalId}
                                    onChange={(e) => setForm({ ...form, nationalId: e.target.value })}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 ml-1">Activation Code</label>
                                <div className="relative">
                                    <Key className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                                    <input
                                        type="text"
                                        required
                                        className="input-premium pl-12"
                                        placeholder="MC-XXXX-XXXX"
                                        value={form.activationCode}
                                        onChange={(e) => setForm({ ...form, activationCode: e.target.value })}
                                    />
                                </div>
                            </div>

                            {error && (
                                <div className="p-3 rounded-xl text-sm bg-red-50 text-red-700 dark:bg-red-900/10 dark:text-red-300 flex items-center gap-2 border border-red-100 dark:border-red-900/30">
                                    <AlertCircle size={16} />
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={loading}
                                className="btn-primary w-full mt-4"
                            >
                                {loading ? 'Verifying...' : 'Retrieve Credentials'}
                            </button>
                        </form>
                    </div>
                ) : (
                    <div className="card-premium fade-in border-t-4 border-t-emerald-500">
                        <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-6 dark:bg-emerald-900/10 dark:text-emerald-300">
                            <CheckCircle size={40} />
                        </div>
                        <h2 className="text-3xl font-bold text-slate-900 dark:text-slate-100 text-center mb-2">Credentials Found</h2>
                        <p className="text-slate-600 dark:text-slate-400 text-center mb-8">Welcome, <strong>{credentials.fullName}</strong>. Here is your secure private key.</p>

                        <div className="p-6 bg-slate-900 rounded-2xl space-y-4 relative overflow-hidden dark:bg-black/30 text-slate-200">
                            <div className="absolute top-0 right-0 p-2 opacity-10">
                                <Shield size={100} className="text-white" />
                            </div>

                            <div className="space-y-2 relative z-10">
                                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">Your Private Key</label>
                                <div className="flex gap-2">
                                    <div className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 font-mono text-sm text-emerald-400 break-all">
                                        {credentials.privateKey}
                                    </div>
                                    <button
                                        onClick={() => copyToClipboard(credentials.privateKey)}
                                        className="p-3 bg-slate-800 text-slate-400 hover:text-white rounded-xl transition-colors border border-slate-700"
                                        title="Copy to clipboard"
                                    >
                                        <Copy size={20} />
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="mt-8 p-4 bg-amber-50 border border-amber-100 dark:bg-amber-900/10 dark:border-amber-900/30 rounded-2xl">
                            <h4 className="text-amber-800 dark:text-amber-400 font-bold text-sm mb-1 flex items-center gap-2">
                                <AlertCircle size={16} />
                                CRITICAL SECURITY WARNING
                            </h4>
                            <p className="text-amber-700 dark:text-amber-300 text-xs leading-relaxed">
                                Never share this key with anyone. Medical staff will never ask for it.
                                Copy this key and import it into MetaMask to access your records.
                            </p>
                        </div>

                        <div className="mt-8 space-y-3">
                            <p className="text-center text-sm text-slate-500 dark:text-slate-400">Once you have imported this key into MetaMask, click below to link it on the blockchain.</p>
                            <button
                                onClick={() => window.location.href = '/login'}
                                className="btn-primary w-full"
                            >
                                Go to Login & Link Wallet
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ClaimAccount;
