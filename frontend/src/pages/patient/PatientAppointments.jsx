import React from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar, Clock, CheckCircle, AlertCircle, User as UserIcon, MapPin } from 'lucide-react';

// Dummy Data
const MOCK_APPOINTMENTS = [
    {
        id: 1,
        doctor: "Dr. Sarah Johnson",
        specialty: "Cardiology",
        date: "2024-03-15",
        time: "10:00 AM",
        reason: "Regular Checkup",
        status: "SCHEDULED",
        location: "Rm 304, West Wing"
    },
    {
        id: 2,
        doctor: "Dr. Emily Chen",
        specialty: "General Medicine",
        date: "2024-02-10",
        time: "02:30 PM",
        reason: "Flu Symptoms",
        status: "COMPLETED",
         location: "Rm 102, East Wing"
    },
    {
        id: 3,
        doctor: "Dr. Michael Ross",
        specialty: "Dermatology",
        date: "2024-01-20",
        time: "11:15 AM",
        reason: "Skin Rash",
        status: "COMPLETED",
         location: "Rm 205, North Wing"
    }
];

const PatientAppointments = () => {
    const { t } = useTranslation();
    const upcoming = MOCK_APPOINTMENTS.find(a => a.status === 'SCHEDULED');
    const past = MOCK_APPOINTMENTS.filter(a => a.status !== 'SCHEDULED');

    const getStatusLabel = (status) => {
        switch (status) {
            case 'SCHEDULED':
            case 'PENDING_REQUEST':
                return t('appointments.status.pending');
            case 'CONFIRMED':
                return t('appointments.status.confirmed');
            case 'CANCELLED':
                return t('appointments.status.cancelled');
            case 'COMPLETED':
                return t('appointments.status.completed');
            default:
                return status;
        }
    };

    return (
        <div className="space-y-6">
             <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-slate-900">{t('appointments.titles.upcoming')}</h1>
                <button className="btn-primary">{t('appointments.actions.reschedule')}</button>
            </div>

            {/* UPCOMING APPOINTMENT */}
            {upcoming && (
                <div className="bg-gradient-to-r from-indigo-600 to-indigo-800 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none"></div>
                    
                    <div className="relative z-10">
                        <div className="flex items-center gap-2 text-indigo-200 mb-2 text-sm font-semibold uppercase tracking-wider">
                            <Clock size={16} />
                            {t('appointments.titles.upcoming')}
                        </div>
                        
                        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
                            <div>
                                <h2 className="text-3xl font-bold mb-1">{upcoming.doctor}</h2>
                                <p className="text-indigo-100 flex items-center gap-2">
                                    <span className="bg-white/20 px-2 py-0.5 rounded text-xs">{upcoming.specialty}</span>
                                    • {upcoming.reason}
                                </p>
                            </div>

                            <div className="text-end">
                                <p className="text-3xl font-bold">{upcoming.time}</p>
                                <p className="text-lg opacity-90">{new Date(upcoming.date).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
                                <p className="text-sm text-indigo-200 mt-1 flex items-center justify-end gap-x-1">
                                    <MapPin size={14} /> {upcoming.location}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* PAST APPOINTMENTS */}
            <div className="card-premium">
                <div className="p-6 border-b border-slate-100">
                    <h2 className="text-lg font-bold text-slate-800">{t('appointments.titles.history')}</h2>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-start">
                        <thead>
                            <tr className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold">
                                <th className="px-6 py-4 text-start">{t('appointments.table.date_time')}</th>
                                <th className="px-6 py-4 text-start">{t('appointments.table.patient_doctor_name')}</th>
                                <th className="px-6 py-4 text-start">{t('appointments.table.reason')}</th>
                                <th className="px-6 py-4 text-start">{t('appointments.table.status')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {past.map((app) => (
                                <tr key={app.id} className="hover:bg-slate-50 transition-colors">
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2">
                                            <Calendar size={16} className="text-slate-400" />
                                            <span className="font-medium text-slate-900">{app.date}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2">
                                            <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs font-bold">
                                                {app.doctor.charAt(0)}
                                            </div>
                                            <div>
                                                <p className="font-semibold text-slate-900 text-sm">{app.doctor}</p>
                                                <p className="text-xs text-slate-500">{app.specialty}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-sm text-slate-600">{app.reason}</td>
                                    <td className="px-6 py-4">
                                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                                            app.status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-slate-100 text-slate-600'
                                        }`}>
                                            {app.status === 'COMPLETED' ? <CheckCircle size={12} /> : <AlertCircle size={12} />}
                                            {getStatusLabel(app.status)}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default PatientAppointments;
