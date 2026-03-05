import React, { useState, useEffect } from 'react';
import { Phone, CheckCircle, User, Clock, CalendarDays } from 'lucide-react';
import api from '../../utils/api';
import { useWeb3 } from '../../contexts/Web3Context';

const DailySchedule = () => {
    const { userInfo } = useWeb3();
    const [appointments, setAppointments] = useState([]);
    const [loading, setLoading] = useState(true);

    const fetchSchedule = async () => {
        if (!userInfo?.id) return;
        try {
            setLoading(true);
            const res = await api.get(`/assistant/appointments/tomorrow?assistantId=${userInfo.id}`);
            setAppointments(res.data);
        } catch (err) {
            console.error("Failed to fetch schedule", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSchedule();
    }, [userInfo]);

    const handleConfirm = async (id) => {
        if (!userInfo?.id) return;
        try {
            await api.patch(`/assistant/appointments/${id}/confirm`, { assistantId: userInfo.id });
            // Update local state
            setAppointments(prev => prev.map(appt => 
                appt.id === id ? { ...appt, status: 'CONFIRMED', confirmationCallDone: true } : appt
            ));
        } catch (err) {
            console.error("Failed to confirm appointment", err);
            alert("Failed to confirm. Please try again.");
        }
    };

    if (loading) return <div className="p-8 text-center text-slate-400">Loading schedule...</div>;

    return (
        <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                <Phone className="text-emerald-600" size={20} />
                Tomorrow's Call List (Confirmation)
            </h3>

            <div className="overflow-hidden bg-white rounded-2xl border border-slate-100 shadow-sm">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-slate-50 border-b border-slate-100">
                            <th className="p-4 text-xs font-black text-slate-400 uppercase tracking-widest">Patient</th>
                            <th className="p-4 text-xs font-black text-slate-400 uppercase tracking-widest">Contact</th>
                            <th className="p-4 text-xs font-black text-slate-400 uppercase tracking-widest">Time</th>
                            <th className="p-4 text-xs font-black text-slate-400 uppercase tracking-widest">Doctor</th>
                            <th className="p-4 text-xs font-black text-slate-400 uppercase tracking-widest text-right">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {appointments.length === 0 ? (
                            <tr>
                                <td colSpan="5" className="p-8 text-center text-slate-400">No appointments scheduled for tomorrow.</td>
                            </tr>
                        ) : (
                            appointments.map(appt => (
                                <tr key={appt.id} className={`group transition-colors ${appt.confirmationCallDone ? 'bg-emerald-50/30' : 'hover:bg-slate-50'}`}>
                                    <td className="p-4">
                                        <p className="font-bold text-slate-900 text-sm">{appt.patient?.name || 'Unknown'}</p>
                                    </td>
                                    <td className="p-4">
                                        <p className="font-mono text-xs text-slate-600">{appt.patient?.phone || 'N/A'}</p>
                                    </td>
                                    <td className="p-4">
                                        <div className="flex items-center gap-2 text-sm text-slate-600 font-medium">
                                            <Clock size={14} className="text-slate-400" />
                                            {new Date(appt.scheduledDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </div>
                                    </td>
                                    <td className="p-4">
                                        <div className="flex items-center gap-2 text-sm text-slate-600">
                                            <User size={14} className="text-slate-400" />
                                            Dr. {appt.doctor.name}
                                        </div>
                                    </td>
                                    <td className="p-4 text-right">
                                        {appt.confirmationCallDone ? (
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 text-emerald-700 rounded-lg text-[10px] font-black uppercase tracking-widest">
                                                <CheckCircle size={12} /> Confirmed
                                            </span>
                                        ) : (
                                            <button
                                                onClick={() => handleConfirm(appt.id)}
                                                className="btn-primary py-2 px-4 text-xs rounded-xl shadow-lg shadow-indigo-100"
                                            >
                                                Confirm
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default DailySchedule;
