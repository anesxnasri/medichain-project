import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    Calendar, Clock, User, Phone, FileText,
    Loader2, Activity, CheckCircle, RefreshCw,
    ArrowRight, Sparkles, Filter
} from 'lucide-react';
import api from '../../utils/api';

const DoctorAppointments = () => {
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();
    const [appointments, setAppointments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('UPCOMING'); // UPCOMING, ALL, COMPLETED
    const [refreshing, setRefreshing] = useState(false);

    const fetchAppointments = async () => {
        try {
            // Use the my-appointments endpoint — backend resolves doctor from wallet header
            const [scheduledRes, confirmedRes] = await Promise.all([
                api.get('/appointments/my-appointments', { params: { status: 'SCHEDULED' } }),
                api.get('/appointments/my-appointments', { params: { status: 'CONFIRMED' } })
            ]);

            let all = [...(scheduledRes.data || []), ...(confirmedRes.data || [])];

            // If "ALL" filter, also fetch completed
            if (filter === 'ALL' || filter === 'COMPLETED') {
                const completedRes = await api.get('/appointments/my-appointments', { params: { status: 'COMPLETED' } });
                all = [...all, ...(completedRes.data || [])];
            }

            // Sort by scheduled date ascending (nearest first)
            all.sort((a, b) => {
                const dateA = new Date(a.scheduledDate || a.requestedDate);
                const dateB = new Date(b.scheduledDate || b.requestedDate);
                return dateA - dateB;
            });

            // Apply filter
            if (filter === 'COMPLETED') {
                all = all.filter(a => a.status === 'COMPLETED');
            } else if (filter === 'UPCOMING') {
                all = all.filter(a => a.status !== 'COMPLETED');
            }

            setAppointments(all);
        } catch (err) {
            console.error('[DoctorAppointments] Failed to fetch:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        setLoading(true);
        fetchAppointments();
    }, [filter]);

    const handleRefresh = () => {
        setRefreshing(true);
        fetchAppointments();
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return '—';
        const d = new Date(dateStr);
        return d.toLocaleDateString(i18n.language, { weekday: 'short', month: 'short', day: 'numeric' });
    };

    const formatTime = (dateStr) => {
        if (!dateStr) return '—';
        const d = new Date(dateStr);
        return d.toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit', hour12: true });
    };

    const getStatusStyle = (status) => {
        const styles = {
            SCHEDULED: {
                bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-100',
                dot: 'bg-indigo-500', label: t('appointments.status.pending')
            },
            CONFIRMED: {
                bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-100',
                dot: 'bg-emerald-500', label: t('appointments.status.confirmed')
            },
            COMPLETED: {
                bg: 'bg-slate-50', text: 'text-slate-500', border: 'border-slate-200',
                dot: 'bg-slate-400', label: t('appointments.status.completed')
            },
            CANCELLED: {
                bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-100',
                dot: 'bg-red-500', label: t('appointments.status.cancelled')
            },
            PENDING_REQUEST: {
                bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-100',
                dot: 'bg-amber-500', label: t('appointments.status.pending')
            }
        };

        return styles[status] || styles.SCHEDULED;
    };

    const isToday = (dateStr) => {
        if (!dateStr) return false;
        const d = new Date(dateStr);
        const now = new Date();
        return d.toDateString() === now.toDateString();
    };

    // ─── Loading ─────────────────────────────────────────────────────
    if (loading) {
        return (
            <div className="flex items-center justify-center p-20">
                <Loader2 className="animate-spin text-indigo-600" size={40} />
            </div>
        );
    }

    const todayCount = appointments.filter(a => isToday(a.scheduledDate || a.requestedDate)).length;

    return (
        <div className="space-y-8 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">{t('appointments.titles.upcoming')}</h1>
                    <p className="text-slate-500 font-medium">
                        {todayCount > 0
                            ? t('appointments.today_count', { count: todayCount })
                            : t('appointments.no_today')}
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    {/* Filter Tabs */}
                    <div className="flex items-center bg-slate-50 rounded-2xl p-1 border border-slate-100">
                        {[
                            { key: 'UPCOMING', label: t('appointments.filters.upcoming') },
                            { key: 'ALL', label: t('appointments.filters.all') },
                            { key: 'COMPLETED', label: t('appointments.filters.past') }
                        ].map(f => (
                            <button
                                key={f.key}
                                onClick={() => setFilter(f.key)}
                                className={`px-5 py-2 rounded-xl text-xs font-black transition-all ${filter === f.key
                                        ? 'bg-white dark:bg-gray-800 text-indigo-600 shadow-sm'
                                        : 'text-slate-500 hover:text-slate-700'
                                    }`}
                            >
                                {f.label}
                            </button>
                        ))}
                    </div>
                    <button
                        onClick={handleRefresh}
                        disabled={refreshing}
                        className="p-3 bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-xl text-slate-500 dark:text-gray-300 hover:text-indigo-600 hover:border-indigo-200 transition-all"
                    >
                        <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} />
                    </button>
                </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                    {
                        label: t('appointments.stats.today'),
                        value: todayCount,
                        icon: Calendar,
                        color: 'text-indigo-600',
                        bg: 'bg-indigo-50',
                        border: 'border-indigo-100'
                    },
                    {
                        label: t('appointments.stats.pending'),
                        value: appointments.filter(a => a.status === 'SCHEDULED').length,
                        icon: Clock,
                        color: 'text-blue-600',
                        bg: 'bg-blue-50',
                        border: 'border-blue-100'
                    },
                    {
                        label: t('appointments.stats.confirmed'),
                        value: appointments.filter(a => a.status === 'CONFIRMED').length,
                        icon: CheckCircle,
                        color: 'text-emerald-600',
                        bg: 'bg-emerald-50',
                        border: 'border-emerald-100'
                    }
                ].map((stat, i) => (
                    <div key={i} className={`card-premium flex items-center gap-4 border ${stat.border}`}>
                        <div className={`p-3 rounded-2xl ${stat.bg} ${stat.color}`}>
                            <stat.icon size={22} />
                        </div>
                        <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{stat.label}</p>
                            <p className="text-2xl font-black text-slate-900">{stat.value}</p>
                        </div>
                    </div>
                ))}
            </div>

            {/* Appointments Table */}
            <div className="card-premium overflow-hidden p-0">
                <div className="overflow-x-auto">
                    <table className="w-full text-start border-collapse">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-100">
                                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-start">{t('appointments.table.date_time')}</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-start">{t('appointments.table.patient_doctor_name')}</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-start">{t('appointments.table.phone')}</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-start">{t('appointments.table.reason')}</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-start">{t('appointments.table.status')}</th>
                                <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-end">{t('appointments.table.actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {appointments.length > 0 ? (
                                appointments.map((appt) => {
                                    const apptDate = appt.scheduledDate || appt.requestedDate;
                                    const today = isToday(apptDate);
                                    const style = getStatusStyle(appt.status);

                                    return (
                                        <tr key={appt.id} className={`hover:bg-indigo-50/30 transition-colors ${today ? 'bg-indigo-50/10' : ''}`}>
                                            {/* Date & Time */}
                                            <td className="px-6 py-4">
                                                <div className="flex items-start gap-3">
                                                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${today ? 'bg-indigo-600 text-white' : 'bg-slate-50 text-slate-400 border border-slate-100'}`}>
                                                        <Calendar size={16} />
                                                    </div>
                                                    <div>
                                                        <p className={`font-black text-sm ${today ? 'text-indigo-600' : 'text-slate-800'}`}>
                                                            {today ? t('appointments.stats.today') : formatDate(apptDate)}
                                                        </p>
                                                        <p className="text-xs text-slate-500 font-bold flex items-center gap-1 mt-0.5">
                                                            <Clock size={10} />
                                                            {formatTime(apptDate)}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Patient */}
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs border border-indigo-100">
                                                        {appt.patient?.name?.charAt(0) || 'P'}
                                                    </div>
                                                    <div>
                                                        <p className="font-bold text-slate-800 text-sm">{appt.patient?.name || t('appointments.unknown')}</p>
                                                        <p className="text-[10px] text-slate-400 font-medium">{appt.patient?.email || ''}</p>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Phone */}
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-2 text-sm text-slate-600">
                                                    <Phone size={13} className="text-slate-400" />
                                                    {appt.patient?.phone || t('appointments.not_available')}
                                                </div>
                                            </td>

                                            {/* Reason */}
                                            <td className="px-6 py-4 max-w-[200px]">
                                                <p className="text-sm text-slate-600 font-medium truncate">
                                                    {appt.notes || t('appointments.general_consultation')}
                                                </p>
                                            </td>

                                            {/* Status */}
                                            <td className="px-6 py-4">
                                                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${style.bg} ${style.text} border ${style.border}`}>
                                                    <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`}></span>
                                                    {style.label}
                                                </span>
                                            </td>

                                            {/* Action */}
                                            <td className="px-6 py-4 text-end">
                                                {appt.status !== 'COMPLETED' ? (
                                                    <button
                                                        onClick={() => navigate(`/doctor/consultation/${appt.id}`)}
                                                        className="inline-flex items-center gap-x-2 px-4 py-2.5 bg-indigo-600 text-white text-[10px] font-black uppercase tracking-widest rounded-xl shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95 whitespace-nowrap"
                                                    >
                                                        <Activity size={14} />
                                                        {t('appointments.actions.view_details')}
                                                        <ArrowRight size={12} />
                                                    </button>
                                                ) : (
                                                    <button
                                                        onClick={() => navigate(`/doctor/records?patientProfileId=${appt.patient?.userId || appt.patient?.walletAddress || ''}`)}
                                                        className="inline-flex items-center gap-x-2 px-4 py-2.5 bg-slate-100 text-slate-600 text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-slate-200 transition-all whitespace-nowrap"
                                                    >
                                                        <FileText size={14} />
                                                        {t('appointments.actions.view_details')}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan="6" className="px-6 py-16 text-center">
                                        <Sparkles size={48} className="mx-auto mb-4 text-slate-200" />
                                        <p className="text-lg font-bold text-slate-400">{t('appointments.empty.title')}</p>
                                        <p className="text-sm text-slate-400 mt-1">
                                            {filter === 'UPCOMING'
                                                ? t('appointments.empty.upcoming')
                                                : t('appointments.empty.filtered')}
                                        </p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default DoctorAppointments;
