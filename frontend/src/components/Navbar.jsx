import { useWeb3 } from '../contexts/Web3Context';
import { truncateAddress } from '../utils/constants';
import { LogOut, Activity, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from './LanguageSwitcher';
import ThemeToggle from './ThemeToggle';

const Navbar = () => {
    const { account, userRole, userInfo, disconnectWallet, isLoggingIn } = useWeb3();
    const { t } = useTranslation();

    const roleLabelMap = {
        0: t('navbar.roles.none'),
        1: t('navbar.roles.super_admin'),
        2: t('navbar.roles.hospital_admin'),
        3: t('navbar.roles.doctor'),
        4: t('navbar.roles.patient'),
        5: t('navbar.roles.iot_device'),
        6: t('navbar.roles.assistant'),
        7: t('navbar.roles.guest')
    };

    return (
        <nav className="fixed top-0 inset-x-0 z-50 glass-morphism border-b border-slate-200/50 dark:bg-slate-950/80 dark:border-slate-800">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex justify-between items-center h-20">
                    {/* Logo */}
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-200/50 dark:shadow-indigo-900/50">
                            <Activity className="text-white" size={24} />
                        </div>
                        <div className="hidden sm:block">
                            <h1 className="text-xl font-black text-slate-900 tracking-tight dark:text-slate-100">{t('navbar.brand_name')}</h1>
                            <p className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest dark:text-indigo-400">{t('navbar.brand_tagline')}</p>
                        </div>
                    </div>

                    {/* Right Side */}
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            <LanguageSwitcher />
                            <ThemeToggle />
                        </div>

                        {account ? (
                            <>
                                <div className="hidden md:flex flex-col items-end text-end">
                                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider dark:text-slate-500">
                                        {roleLabelMap[userRole] || t('navbar.roles.guest')}
                                    </span>
                                    <span className="text-sm font-bold text-slate-900 dark:text-slate-200">
                                        {userInfo?.isActive ? `● ${t('navbar.status.online')}` : `● ${t('navbar.status.offline')}`}
                                    </span>
                                </div>

                                <div className="flex items-center gap-3 bg-white/50 border border-slate-200 rounded-2xl px-4 py-2 shadow-sm dark:bg-slate-900/50 dark:border-slate-800">
                                    <div className="w-8 h-8 bg-indigo-100 text-indigo-600 rounded-lg flex items-center justify-center dark:bg-indigo-500/20 dark:text-indigo-300">
                                        <User size={18} />
                                    </div>
                                    <span className="text-sm font-mono font-bold text-slate-700 dark:text-slate-300">
                                        {truncateAddress(account)}
                                    </span>
                                    <button
                                        onClick={async () => {
                                            console.log("[UI-Checkpoint] Logout Button Clicked");
                                            await disconnectWallet();
                                            window.location.href = '/';
                                        }}
                                        className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:text-slate-500 dark:hover:text-red-400 dark:hover:bg-slate-800 rounded-lg transition-all"
                                        title={t('logout')}
                                    >
                                        <LogOut size={18} />
                                    </button>
                                </div>

                            </>
                        ) : (
                            null // Connect button removed per requirement to only have "Get Started" on landing page
                        )}
                    </div>
                </div>
            </div>
        </nav>
    );
};

export default Navbar;
