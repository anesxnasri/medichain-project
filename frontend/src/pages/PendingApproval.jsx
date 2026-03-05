import React from 'react';
import { useWeb3 } from '../contexts/Web3Context';
import { Clock, ShieldAlert, Mail, Wallet, LogOut } from 'lucide-react';
import Navbar from '../components/Navbar';

const PendingApproval = () => {
    const { account, userInfo, disconnectWallet } = useWeb3();

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 pt-24 transition-colors duration-300">
            <Navbar />
            <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl shadow-xl shadow-slate-200/60 dark:shadow-slate-950/50 p-8 border border-slate-100 dark:border-slate-800 fade-in">
                <div className="text-center mb-8">
                    <div className="w-20 h-20 bg-amber-50 dark:bg-amber-900/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-amber-100 dark:border-amber-900/30">
                        <Clock className="w-10 h-10 text-amber-500 animate-pulse" />
                    </div>
                    <h1 className="text-2xl font-black text-slate-900 dark:text-slate-100 mb-2">Registration Pending</h1>
                    <p className="text-slate-500 dark:text-slate-400">Your account is currently waiting for hospital administrator approval.</p>
                </div>

                <div className="space-y-4 mb-8">
                    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700 flex items-center gap-4">
                        <div className="w-10 h-10 bg-white dark:bg-slate-800 rounded-xl shadow-sm flex items-center justify-center">
                            <Mail className="w-5 h-5 text-indigo-500" />
                        </div>
                        <div className="overflow-hidden">
                            <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400 dark:text-slate-500">Email Address</p>
                            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 truncate">{userInfo?.email || 'N/A'}</p>
                        </div>
                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-700 flex items-center gap-4">
                        <div className="w-10 h-10 bg-white dark:bg-slate-800 rounded-xl shadow-sm flex items-center justify-center">
                            <Wallet className="w-5 h-5 text-indigo-500" />
                        </div>
                        <div className="overflow-hidden">
                            <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400 dark:text-slate-500">Wallet Address</p>
                            <p className="text-[11px] font-mono font-medium text-slate-700 dark:text-slate-300 break-all">{account}</p>
                        </div>
                    </div>
                </div>

                <div className="bg-indigo-50 dark:bg-indigo-900/10 rounded-2xl p-4 border border-indigo-100 dark:border-indigo-900/30 flex gap-3 mb-8">
                    <ShieldAlert className="w-6 h-6 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <p className="text-xs text-indigo-800 dark:text-indigo-300 leading-relaxed">
                        Please provide your wallet address to your supervisor or the hospital administrator to complete the verification process.
                    </p>
                </div>

                <button
                    onClick={disconnectWallet}
                    className="w-full flex items-center justify-center gap-2 py-4 bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white font-bold rounded-2xl transition-all shadow-lg shadow-slate-200 dark:shadow-indigo-900/30"
                >
                    <LogOut size={18} />
                    Sign Out
                </button>
            </div>
        </div>
    );
};

export default PendingApproval;
