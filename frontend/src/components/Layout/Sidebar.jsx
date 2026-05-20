import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  Users,
  FileText,
  Calendar,
  Activity,
  LogOut,
  UserPlus,
  ClipboardList,
  Building
} from 'lucide-react';
import { useWeb3 } from '../../contexts/Web3Context';
import { ROLES } from '../../utils/constants';

const Sidebar = () => {
  const { t } = useTranslation();
  const { userRole, disconnectWallet } = useWeb3();
  const locationObj = useLocation();

  const getMenuItems = (role) => {
    switch (role) {
      case ROLES.SUPER_ADMIN:
        return [
          { icon: LayoutDashboard, label: t('sidebar.dashboard'), to: '/admin', end: true },
          { icon: Activity, label: t('sidebar.network_stats'), to: '/admin/stats' },
        ];
      case ROLES.HOSPITAL_ADMIN:
        return [
          { icon: LayoutDashboard, label: t('sidebar.dashboard'), to: '/hospital', end: true },
          { icon: Users, label: t('sidebar.doctors'), to: '/hospital/doctors' },
          { icon: UserPlus, label: t('sidebar.staff'), to: '/hospital/staff' },
          { icon: Building, label: t('sidebar.rooms'), to: '/hospital/rooms' },
        ];
      case ROLES.DOCTOR:
        return [
          { icon: Activity, label: t('sidebar.opservation'), to: '/doctor', end: true },
          { icon: Users, label: t('sidebar.patients'), to: '/doctor/patients' },
          { icon: Calendar, label: t('sidebar.appointments'), to: '/doctor/appointments' },
          { icon: FileText, label: t('sidebar.records'), to: '/doctor/records' },
        ];
      case ROLES.PATIENT:
        return [
          { icon: LayoutDashboard, label: t('sidebar.dashboard'), to: '/patient', end: true },
          { icon: FileText, label: t('sidebar.my_records'), to: '/patient/records' },
          { icon: Calendar, label: t('sidebar.my_appointments'), to: '/patient/appointments' },
        ];
      case ROLES.ASSISTANT:
        return [
          { icon: LayoutDashboard, label: t('sidebar.dashboard'), to: '/assistant', end: true },
          { icon: ClipboardList, label: t('sidebar.tasks'), to: '/assistant/tasks' },
        ];
      default:
        return [];
    }
  };

  const location = locationObj.pathname;
  let simulatedRole = userRole;
  if (!userRole || userRole === ROLES.GUEST || userRole === ROLES.NONE) {
    if (location.startsWith('/admin')) simulatedRole = ROLES.SUPER_ADMIN;
    else if (location.startsWith('/hospital')) simulatedRole = ROLES.HOSPITAL_ADMIN;
    else if (location.startsWith('/doctor')) simulatedRole = ROLES.DOCTOR;
    else if (location.startsWith('/patient')) simulatedRole = ROLES.PATIENT;
    else if (location.startsWith('/assistant')) simulatedRole = ROLES.ASSISTANT;
  }

  const menuItems = getMenuItems(simulatedRole);

  return (
    <aside className="fixed inset-y-0 start-0 z-50 w-64 bg-white text-slate-700 transition-transform duration-300 ease-in-out border-e border-slate-200 dark:bg-slate-950 dark:text-slate-200 dark:border-slate-800">
      {/* Brand */}
      <div className="flex items-center gap-3 h-20 px-6 border-b border-slate-200 dark:border-slate-800">
        <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-200 dark:shadow-indigo-900/50">
          <Activity className="text-white" size={24} />
        </div>
        <div>
          <h1 className="text-xl font-black tracking-tight dark:text-slate-100">{t('sidebar.brand_name')}</h1>
          <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest">
            {t('sidebar.brand_tagline')}
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="p-4 space-y-2">
        {menuItems.map((item, index) => (
          <NavLink
            key={index}
            to={item.to}
            end={item.end || item.to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group ${isActive
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/20'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900 dark:hover:text-slate-100'
              }`
            }
          >
            <item.icon size={20} className="transition-transform group-hover:scale-110 me-0" />
            <span className="font-medium text-sm">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Footer / Logout */}
      <div className="absolute bottom-0 inset-x-0 p-4 border-t border-slate-200 dark:border-slate-800">
        <button
          onClick={async () => {
            await disconnectWallet();
            window.location.href = '/';
          }}
          className="flex items-center gap-3 w-full px-4 py-3 text-slate-600 hover:text-red-500 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-slate-900 rounded-xl transition-all"
        >
          <LogOut size={20} />
          <span className="font-medium text-sm">{t('sidebar.logout')}</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
