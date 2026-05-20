import React, { useState, useEffect } from 'react';
import { useWeb3 } from '../contexts/Web3Context';
import { Shield, Lock, Activity, Zap, ChevronRight, CheckCircle, Globe, Database } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROLES } from '../utils/constants';
import { normalizeUserRole } from '../shared/constants/roles';
import { useTranslation } from 'react-i18next';
import Navbar from '../components/Navbar';

const Home = () => {
    const { account, connectWallet, isLoading, isLoggingIn, loadingStage, userRole } = useWeb3();
    const { t } = useTranslation();
    const [effectiveRole, setEffectiveRole] = useState(ROLES.NONE);

    useEffect(() => {
        const storedRole = localStorage.getItem('userRole');
        if (storedRole) {
            setEffectiveRole(normalizeUserRole(storedRole));
        } else if (userRole) {
            setEffectiveRole(normalizeUserRole(userRole));
        }
    }, [userRole]);

    const buttonDisabled = isLoading || isLoggingIn;
    const buttonText = isLoggingIn
        ? t('home.buttons.logging_in')
        : (isLoading ? t('home.buttons.connecting') : t('home.buttons.connect_wallet'));

    const getDashboardLink = () => {
        console.log("Current userRole for redirect:", effectiveRole, " (Type:", typeof effectiveRole, ")");

        // Ensure consistent comparison (ROLES.HOSPITAL_ADMIN is 2)
        const roleMap = {
            [ROLES.SUPER_ADMIN]: '/admin',
            [ROLES.HOSPITAL_ADMIN]: '/hospital',
            [ROLES.DOCTOR]: '/doctor',
            [ROLES.PATIENT]: '/patient',
            [ROLES.ASSISTANT]: '/assistant',
            [ROLES.GUEST]: '/pending-approval',
            [ROLES.IOT_DEVICE]: '/iot'
        };

        const target = roleMap[effectiveRole] || '/';

        console.log(`[App Redirect] Role: ${effectiveRole} -> Target: ${target}`);
        return target;
    };

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 overflow-x-hidden transition-colors duration-300">
            {/* Unified Navbar */}
            <Navbar />

            {/* Hero Section */}
            <section className="relative min-h-screen flex flex-col justify-center items-center text-center px-4 sm:px-6 lg:px-8 pt-20">
                {/* Background Blobs */}
                <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-500/10 rounded-full blur-[120px] -z-10 animate-float"></div>
                <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/10 rounded-full blur-[120px] -z-10 animate-float" style={{ animationDelay: '2s' }}></div>

                <div className="max-w-5xl mx-auto">
                    <div className="fade-in flex flex-col items-center">
                        <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-sm font-bold mb-8 border border-indigo-100 dark:border-indigo-500/20">
                            <Zap size={16} />
                            {t('home.hero.badge')}
                        </span>
                        <h1 className="text-6xl lg:text-8xl font-black text-slate-900 dark:text-slate-100 tracking-tight mb-8">
                            {t('home.hero.title_line1')} <br />
                            <span className="text-gradient-indigo">{t('home.hero.title_line2')}</span>
                        </h1>
                        <p className="max-w-2xl text-xl text-slate-600 dark:text-slate-400 mb-12 leading-relaxed mx-auto">
                            {t('home.hero.description')}
                        </p>

                        {!account ? (
                            <div className="space-y-8 w-full flex flex-col items-center">
                                <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                                    <button
                                        onClick={connectWallet}
                                        disabled={buttonDisabled}
                                        className={`btn-primary text-lg px-10 py-4 group ${buttonDisabled ? 'opacity-70 cursor-not-allowed' : ''}`}
                                    >
                                        {t('home.buttons.get_started')}
                                        {!buttonDisabled && <ChevronRight className="group-hover:translate-x-1 transition-transform" size={20} />}
                                    </button>
                                </div>
                                {buttonDisabled && loadingStage && (
                                    <p className="text-sm text-slate-500 dark:text-slate-400 font-medium animate-pulse">
                                        {loadingStage}
                                    </p>
                                )}
                                {/* Role selection removed for cleaner interface per requirements */}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center gap-6">
                                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-500/10 px-6 py-3 rounded-2xl border border-emerald-100 dark:border-emerald-500/20">
                                    <CheckCircle size={20} />
                                    {t('home.wallet_connected')}
                                </div>
                                <div className="text-center w-full max-w-md">
                                    <p className="text-slate-400 dark:text-slate-500 font-mono text-sm mb-6 break-all bg-slate-100 dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                                        {account}
                                    </p>

                                    <div className="flex flex-col sm:flex-row gap-4 items-center justify-center">
                                        {isLoading ? (
                                            <div className="flex items-center gap-3 px-8 py-4 bg-slate-50 dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 text-slate-400 dark:text-slate-500 animate-pulse">
                                                <Activity className="animate-spin" size={20} />
                                                <span>{t('home.fetching_profile')}</span>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col gap-4 items-center w-full">
                                                <Link
                                                    to={getDashboardLink()}
                                                    className="btn-primary w-full text-lg px-10 py-4 rounded-2xl shadow-xl shadow-indigo-100 dark:shadow-indigo-900/20 flex items-center justify-center gap-2"
                                                >
                                                    {t('home.buttons.go_to_dashboard')}
                                                    <ChevronRight size={20} />
                                                </Link>

                                                {effectiveRole === ROLES.NONE && (
                                                    <div className="w-full p-6 bg-amber-50 dark:bg-amber-900/10 rounded-2xl border border-amber-200 dark:border-amber-900/30">
                                                        <h3 className="text-amber-800 dark:text-amber-400 font-bold mb-2">{t('home.unregistered.title')}</h3>
                                                        <p className="text-sm text-amber-700 dark:text-amber-300 mb-4">
                                                            {t('home.unregistered.description')}
                                                        </p>
                                                        <p className="text-xs text-amber-600 dark:text-amber-500 italic">
                                                            {t('home.unregistered.solution')}
                                                        </p>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {/* Features Grid */}
            <section id="features" className="py-24 bg-white/50 backdrop-blur-sm border-y border-slate-100 dark:bg-slate-900/50 dark:border-slate-800">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
                        <div className="space-y-4 fade-in flex flex-col items-center text-center">
                            <div className="w-16 h-16 bg-indigo-600 text-white rounded-2xl flex items-center justify-center shadow-xl shadow-indigo-200 dark:shadow-indigo-900/40 mb-2">
                                <Shield size={32} />
                            </div>
                            <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('home.features.security.title')}</h3>
                            <p className="text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm">
                                {t('home.features.security.description')}
                            </p>
                        </div>
                        <div className="space-y-4 fade-in flex flex-col items-center text-center" style={{ animationDelay: '0.1s' }}>
                            <div className="w-16 h-16 bg-purple-600 text-white rounded-2xl flex items-center justify-center shadow-xl shadow-purple-200 dark:shadow-purple-900/40 mb-2">
                                <Lock size={32} />
                            </div>
                            <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('home.features.privacy.title')}</h3>
                            <p className="text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm">
                                {t('home.features.privacy.description')}
                            </p>
                        </div>
                        <div className="space-y-4 fade-in flex flex-col items-center text-center" style={{ animationDelay: '0.2s' }}>
                            <div className="w-16 h-16 bg-emerald-600 text-white rounded-2xl flex items-center justify-center shadow-xl shadow-emerald-200 dark:shadow-emerald-900/40 mb-2">
                                <Globe size={32} />
                            </div>
                            <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('home.features.global_access.title')}</h3>
                            <p className="text-slate-600 dark:text-slate-400 leading-relaxed max-w-sm">
                                {t('home.features.global_access.description')}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Stats / Trust Section */}
            <section className="py-24">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="card-premium grid grid-cols-2 md:grid-cols-4 gap-8 text-center border-white/50 dark:border-slate-800/50">
                        <div>
                            <p className="text-4xl font-black text-indigo-600 dark:text-indigo-400 mb-1">100%</p>
                            <p className="text-slate-500 dark:text-slate-400 font-semibold text-sm uppercase tracking-wider">{t('home.stats.uptime')}</p>
                        </div>
                        <div>
                            <p className="text-4xl font-black text-indigo-600 dark:text-indigo-400 mb-1">0</p>
                            <p className="text-slate-500 dark:text-slate-400 font-semibold text-sm uppercase tracking-wider">{t('home.stats.data_breaches')}</p>
                        </div>
                        <div>
                            <p className="text-4xl font-black text-indigo-600 dark:text-indigo-400 mb-1">24/7</p>
                            <p className="text-slate-500 dark:text-slate-400 font-semibold text-sm uppercase tracking-wider">{t('home.stats.availability')}</p>
                        </div>
                        <div>
                            <p className="text-4xl font-black text-indigo-600 dark:text-indigo-400 mb-1">Web3</p>
                            <p className="text-slate-500 dark:text-slate-400 font-semibold text-sm uppercase tracking-wider">{t('home.stats.powered')}</p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Footer-ish CTA */}
            <section className="py-24 text-center">
                <div className="max-w-3xl mx-auto px-4 flex flex-col items-center">
                    <h2 className="text-4xl font-bold text-slate-900 dark:text-slate-100 mb-6">{t('home.cta.title')}</h2>
                    <p className="text-slate-600 dark:text-slate-400 mb-10 text-lg leading-relaxed">{t('home.cta.description')}</p>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-12 w-full">
                        <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400 font-medium bg-white dark:bg-slate-900 px-6 py-3 rounded-full border border-slate-100 dark:border-slate-800 shadow-sm">
                            <Database size={20} className="text-indigo-500" />
                            {t('home.cta.ipfs_storage')}
                        </div>
                        <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400 font-medium bg-white dark:bg-slate-900 px-6 py-3 rounded-full border border-slate-100 dark:border-slate-800 shadow-sm">
                            <Activity size={20} className="text-emerald-500" />
                            {t('home.cta.evm_compatible')}
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
};

export default Home;
