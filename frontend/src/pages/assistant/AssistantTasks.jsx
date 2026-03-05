import React, { useState, useEffect } from 'react';
import {
    Clock,
    CheckCircle,
    Calendar,
    User,
    Phone,
    Mail,
    ExternalLink,
    Loader2,
    Check,
    Stethoscope,
    AlertCircle,
    ChevronRight,
    ArrowRight
} from 'lucide-react';
import ScheduleModal from '../../components/ScheduleModal';
import api from '../../utils/api';

const AssistantTasks = () => {
    const [bookingRequests, setBookingRequests] = useState([]);
    const [confirmations, setConfirmations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [actionId, setActionId] = useState(null);

    // Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedTask, setSelectedTask] = useState(null);

    // defined with useCallback to be stable for useEffect and manual refreshes
    const fetchData = React.useCallback(async (isBackground = false) => {
        // Efficiency: Only poll when window is focused (if background poll)
        if (isBackground && document.visibilityState !== 'visible') return;

        try {
            if (!isBackground) setLoading(true);

            const [requestsRes, tomorrowRes] = await Promise.all([
                api.get('/assistant/tasks'),
                api.get('/assistant/appointments/tomorrow')
            ]);

            setBookingRequests(requestsRes.data || []);
            setConfirmations(tomorrowRes.data || []);
        } catch (err) {
            console.error("[AssistantTasks] Workflow fetch failed:", err);
            if (err.response?.status === 404) {
                console.warn("[AssistantTasks] Assistant profile possibly missing in DB.");
            }
        } finally {
            if (!isBackground) setLoading(false);
        }
    }, []);

    useEffect(() => {
        // Initial fetch
        fetchData(false);

        // Poll every 5 seconds
        const intervalId = setInterval(() => fetchData(true), 5000);

        return () => clearInterval(intervalId);
    }, [fetchData]);

    const handleOpenSchedule = (task) => {
        setSelectedTask(task);
        setIsModalOpen(true);
    };

    const handleScheduleConfirm = async (appointmentId, appointmentDate) => {
        try {
            setActionId(selectedTask.id);
            setIsModalOpen(false);

            await api.put(`/appointments/${appointmentId}/schedule`, {
                appointment_date: appointmentDate
            });

            // Refresh data after scheduling
            await fetchData();
            alert("Appointment scheduled successfully!");
        } catch (err) {
            console.error(err);
            alert(err.response?.data?.message || "Failed to schedule appointment");
        } finally {
            setActionId(null);
            setSelectedTask(null);
        }
    };

    const handleConfirmAppointment = async (apptId) => {
        try {
            setActionId(apptId);
            await api.patch(`/assistant/appointments/${apptId}/confirm`);
            setConfirmations(prev => prev.filter(a => a.id !== apptId));
        } catch (err) {
            alert("Failed to confirm appointment");
        } finally {
            setActionId(null);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center p-20 space-y-4">
                <Loader2 className="animate-spin text-indigo-600" size={48} />
                <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">Syncing workflow queue...</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-fade-in max-w-7xl mx-auto">
            <div>
                <h1 className="text-3xl font-black text-slate-900 tracking-tight">Clinical Tasks</h1>
                <p className="text-slate-500 font-medium">Manage doctor requests and patient confirmations</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                {/* Left Panel: Booking Requests */}
                <div className="space-y-6">
                    <div className="flex items-center justify-between">
                        <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                            <Clock className="text-amber-500" size={24} />
                            Doctor Requests
                        </h2>
                        <span className="px-3 py-1 bg-amber-50 text-amber-600 rounded-full text-xs font-black uppercase tracking-widest border border-amber-100">
                            {bookingRequests.length} Pending
                        </span>
                    </div>

                    <div className="space-y-4">
                        {bookingRequests.length > 0 ? (
                            bookingRequests.map((task) => (
                                <div key={task.id} className="card-premium group hover:border-amber-200 transition-all">
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="space-y-3 flex-1">
                                            <div className="flex items-center gap-2">
                                                <div className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center text-slate-400 group-hover:bg-amber-50 group-hover:text-amber-500 transition-colors">
                                                    <Stethoscope size={20} />
                                                </div>
                                                <div>
                                                    <p className="text-sm font-black text-slate-900 leading-tight">
                                                        {task.type === 'BOOKING_REQUEST' ? 'Booking Request' : 'Confirmation Call'}
                                                    </p>
                                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                                        Status: {task.status}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 group-hover:bg-white transition-colors">
                                                <p className="text-xs text-slate-600 font-medium leading-relaxed">
                                                    {task.description}
                                                </p>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-bold text-slate-500">
                                                <div className="flex items-center gap-1">
                                                    <User size={14} className="text-indigo-500" />
                                                    {task.relatedPatient?.name || "Unregistered Patient"}
                                                </div>
                                                {task.relatedPatient?.phone && (
                                                    <div className="flex items-center gap-1">
                                                        <Phone size={14} className="text-indigo-500" />
                                                        {task.relatedPatient.phone}
                                                    </div>
                                                )}
                                                {task.relatedPatient?.email && (
                                                    <div className="flex items-center gap-1">
                                                        <Mail size={14} className="text-indigo-500" />
                                                        {task.relatedPatient.email}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <button
                                            onClick={() => handleOpenSchedule(task)}
                                            disabled={!!actionId}
                                            className="px-5 py-4 bg-amber-500 text-white rounded-2xl shadow-lg shadow-amber-100 hover:bg-amber-600 transition-all active:scale-95 disabled:opacity-50 flex flex-col items-center justify-center gap-1"
                                        >
                                            {actionId === task.id ? (
                                                <Loader2 className="animate-spin" size={20} />
                                            ) : (
                                                <>
                                                    <Check size={20} />
                                                    <span className="text-[10px] font-black uppercase">Schedule</span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="text-center py-16 bg-slate-50/50 rounded-[2.5rem] border border-dashed border-slate-200">
                                <CheckCircle className="mx-auto text-slate-200 mb-4" size={48} />
                                <p className="text-slate-400 font-bold">Queue Clear</p>
                                <p className="text-[10px] text-slate-300 uppercase tracking-widest">No pending booking requests</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Panel: Tomorrow Confirmations */}
                <div className="space-y-6">
                    <div className="flex items-center justify-between">
                        <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                            <Calendar className="text-emerald-500" size={24} />
                            Daily Confirmations
                        </h2>
                        <span className="px-3 py-1 bg-emerald-50 text-emerald-600 rounded-full text-xs font-black uppercase tracking-widest border border-emerald-100">
                            {confirmations.length} for Tomorrow
                        </span>
                    </div>

                    <div className="space-y-4">
                        {confirmations.length > 0 ? (
                            confirmations.map((appt) => (
                                <div key={appt.id} className="card-premium group hover:border-emerald-200 transition-all">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-4">
                                            <div className="w-14 h-14 bg-slate-50 rounded-2xl flex flex-col items-center justify-center border border-slate-100 group-hover:bg-emerald-50 transition-colors">
                                                <span className="text-[8px] font-black text-slate-400 uppercase tracking-tight">Tomorrow</span>
                                                <span className="text-lg font-black text-slate-900 leading-none">
                                                    {new Date(appt.scheduledDate).getHours()}:00
                                                </span>
                                            </div>
                                            <div>
                                                <h3 className="font-black text-slate-900">{appt.patient?.name}</h3>
                                                <p className="text-xs font-bold text-slate-400">
                                                    With <span className="text-indigo-600">{appt.doctor?.name}</span>
                                                </p>
                                                <div className="flex items-center gap-3 mt-1">
                                                    <a href={`tel:${appt.patient?.phone}`} className="text-[10px] font-black text-indigo-500 uppercase tracking-widest hover:underline flex items-center gap-1">
                                                        <Phone size={10} /> Call Patient
                                                    </a>
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            onClick={() => handleConfirmAppointment(appt.id)}
                                            disabled={!!actionId}
                                            className="px-6 py-3 bg-emerald-500 text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-lg shadow-emerald-100 hover:bg-emerald-600 transition-all active:scale-95 disabled:opacity-50"
                                        >
                                            {actionId === appt.id ? <Loader2 className="animate-spin" size={16} /> : "Record Call"}
                                        </button>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="text-center py-16 bg-slate-50/50 rounded-[2.5rem] border border-dashed border-slate-200">
                                <Calendar className="mx-auto text-slate-200 mb-4" size={48} />
                                <p className="text-slate-400 font-bold">No Appointments</p>
                                <p className="text-[10px] text-slate-300 uppercase tracking-widest">Nothing to confirm for tomorrow</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Action Footer */}
            <div className="p-6 bg-indigo-50/50 rounded-[2.5rem] border border-indigo-100/50 flex items-center gap-4">
                <AlertCircle className="text-indigo-600 shrink-0" />
                <p className="text-xs font-medium text-indigo-700 leading-relaxed">
                    <strong>Workflow Note:</strong> Completing a request marks it as processed in the clinical system. Ensure you have contacted the patient and secured a slot before closing the task.
                </p>
            </div>

            <ScheduleModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onConfirm={handleScheduleConfirm}
                appointment={selectedTask?.appointment}
            />
        </div>
    );
};

export default AssistantTasks;
