import React from 'react';
import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Sidebar from './Sidebar';
import { useWeb3 } from '../../contexts/Web3Context';
import { truncateAddress } from '../../utils/constants';
import { User, Bell } from 'lucide-react';
import ThemeToggle from '../ThemeToggle';
import LanguageSwitcher from '../LanguageSwitcher';

const MainLayout = () => {
  const { i18n } = useTranslation();
  const { account, userInfo } = useWeb3();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex" dir={i18n.dir()}>
      <Sidebar />

      {/* Main Content Area - Added margin-start to offset fixed sidebar */}
      <main className="flex-1 transition-all duration-300 ms-64">
        {/* Top Header */}
        <header className="h-20 bg-white/80 backdrop-blur-md border-b border-slate-200 sticky top-0 z-40 px-8 flex items-center justify-between dark:bg-slate-900/90 dark:border-slate-800">
          <div>
            <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">
              {userInfo?.name ? `Welcome back, ${userInfo.name}` : 'Overview'}
            </h2>
            <p className="text-xs text-slate-500 font-medium mt-1 dark:text-slate-400">
              {new Date().toLocaleDateString(i18n.language, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
          </div>

          <div className="flex items-center gap-4">
            <LanguageSwitcher />
            <ThemeToggle />

            <button className="p-2.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:text-slate-400 dark:hover:text-indigo-300 dark:hover:bg-slate-800 rounded-xl transition-all relative">
              <Bell size={20} />
              <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border border-white dark:border-slate-900"></span>
            </button>

            <div className="flex items-center gap-3 ps-4 border-s border-slate-200 dark:border-slate-800">
              <div className="text-end hidden md:block">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{truncateAddress(account)}</p>
                <p className="text-xs font-semibold text-emerald-600 flex items-center justify-end gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Connected
                </p>
              </div>
              <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center border-2 border-white shadow-sm dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-slate-800">
                <User size={20} />
              </div>
            </div>
          </div>
        </header>

        {/* Content Render Point */}
        <div className="p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default MainLayout;
