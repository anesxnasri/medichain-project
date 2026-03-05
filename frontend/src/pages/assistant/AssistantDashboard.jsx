import React, { useState, useEffect, useCallback } from 'react';
import {
    LayoutDashboard,
    Calendar,
    Users,
    ClipboardList,
    CheckCircle,
    Clock,
    AlertCircle,
    ChevronRight,
    Search,
    Plus,
    X,
    UserPlus,
    Loader2,
    Mail,
    Phone,
    Stethoscope,
    AlertTriangle
} from 'lucide-react';
import api from '../../utils/api';
import ScheduleModal from '../../components/ScheduleModal';

const AssistantDashboard = () => {
    const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
    const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
    const [doctors, setDoctors] = useState([]);
    const [loadingDoctors, setLoadingDoctors] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [formData, setFormData] = useState({
        fullName: '',
        email: '',
        phone: '',
        doctorId: ''
    });

    // Task Management State
    const [tasks, setTasks] = useState([]);
    const [loadingTasks, setLoadingTasks] = useState(false);
    const [selectedTask, setSelectedTask] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);

    const refreshData = useCallback(async (isBackground = false) => {
        // Efficiency: Only poll when window is focused (if background poll)
        if (isBackground && document.visibilityState !== 'visible') return;

        try {
            if (!isBackground) {
                setLoadingDoctors(true);
                setLoadingTasks(true);
            }

            const [doctorsRes, tasksRes] = await Promise.all([
                api.get('/assistant/doctors'),
                api.get('/assistant/tasks')
            ]);

            setDoctors(doctorsRes.data || []);
            setTasks(tasksRes.data || []);
        } catch (err) {
            console.error("Error refreshing assistant data:", err);
        } finally {
            if (!isBackground) {
                setLoadingDoctors(false);
                setLoadingTasks(false);
            }
        }
    }, [setLoadingDoctors, setLoadingTasks, setDoctors, setTasks]);

    useEffect(() => {
        // Initial fetch
        refreshData(false);

        // Poll every 5 seconds
        const intervalId = setInterval(() => refreshData(true), 5000);

        return () => clearInterval(intervalId);
    }, [refreshData]);

    const handleConfirmSchedule = async (id, date) => {
        try {
            await api.put(`/appointments/${id}/schedule`, {
                appointment_date: date
            });
            alert("Appointment scheduled successfully!");
            setIsModalOpen(false);
            fetchTasks(); // Refresh list
        } catch (err) {
            alert("Failed to schedule appointment: " + (err.response?.data?.message || err.message));
        }
    };

    const handleInvite = async (e) => {
        e.preventDefault();
        try {
            setSubmitting(true);
            await api.post('/assistant/invite', formData);
            alert("Patient invited successfully!");
            setIsInviteModalOpen(false);
            setFormData({ fullName: '', email: '', phone: '', doctorId: '' });
        } catch (err) {
            alert("Failed to invite patient: " + (err.response?.data?.message || err.message));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="space-y-8 animate-fade-in">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">Assistant Dashboard</h1>
                    <p className="text-slate-500 font-medium">Administrative & Appointment Management</p>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        onClick={() => window.location.href = '/assistant/calendar'}
                        className="bg-white text-slate-700 border border-slate-200 py-3 px-6 rounded-2xl font-black text-sm flex items-center gap-2 hover:bg-slate-50 transition-all shadow-sm"
                    >
                        <Calendar size={20} className="text-indigo-600" />
                        Calendar Manager
                    </button>
                    <button
                        onClick={() => setIsBookingModalOpen(true)}
                        className="bg-white text-slate-700 border border-slate-200 py-3 px-6 rounded-2xl font-black text-sm flex items-center gap-2 hover:bg-slate-50 transition-all shadow-sm"
                    >
                        <Calendar size={20} className="text-amber-600" />
                        Quick Appointment
                    </button>
                    <button
                        onClick={() => setIsInviteModalOpen(true)}
                        className="btn-primary py-3 px-6 flex items-center gap-2 shadow-xl shadow-indigo-100"
                    >
                        <UserPlus size={20} />
                        Add New Patient
                    </button>
                </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {[
                    { label: 'Pending Bookings', value: tasks.length, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50' },
                    { label: 'Confirmed Today', value: '8', icon: CheckCircle, color: 'text-emerald-600', bg: 'bg-emerald-50' },
                    { label: 'Doctors Managed', value: doctors.length, icon: Stethoscope, color: 'text-indigo-600', bg: 'bg-indigo-50' },
                    { label: 'Urgent Tasks', value: tasks.filter(t => t.description?.toLowerCase().includes('urgent')).length, icon: AlertCircle, color: 'text-red-600', bg: 'bg-red-50' }
                ].map((stat, i) => (
                    <div key={i} className="card-premium flex items-center gap-4">
                        <div className={`p-3 rounded-2xl ${stat.bg} ${stat.color}`}>
                            <stat.icon size={24} />
                        </div>
                        <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{stat.label}</p>
                            <p className="text-2xl font-black text-slate-900">{stat.value}</p>
                        </div>
                    </div>
                ))}
            </div>

            {/* Pending Tasks Table Section */}
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <h3 className="text-xl font-black text-slate-900 tracking-tight">Pending Clinical Requests</h3>
                    <button
                        onClick={() => window.location.href = '/assistant/tasks'}
                        className="text-indigo-600 font-bold text-sm flex items-center gap-1 hover:underline"
                    >
                        View Full Queue <ChevronRight size={16} />
                    </button>
                </div>

                <div className="card-premium overflow-hidden border-slate-100 p-0">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-slate-50 border-b border-slate-100">
                                <tr>
                                    <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Patient</th>
                                    <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Request Details</th>
                                    <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {tasks.length > 0 ? tasks.slice(0, 5).map(task => (
                                    <tr key={task.id} className="hover:bg-slate-50 transition-colors">
                                        <td className="px-6 py-4">
                                            <p className="font-bold text-slate-900">{task.relatedPatient?.name || 'Unknown'}</p>
                                            <p className="text-[11px] text-slate-500 font-medium">{task.relatedPatient?.phone || 'No Phone'}</p>
                                        </td>
                                        <td className="px-6 py-4">
                                            <p className="text-sm font-medium text-slate-600 line-clamp-1">{task.description}</p>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <button
                                                onClick={() => {
                                                    setSelectedTask(task);
                                                    setIsModalOpen(true);
                                                }}
                                                className="bg-amber-500 text-white px-4 py-2 rounded-xl font-black text-xs uppercase tracking-widest shadow-lg shadow-amber-100 hover:bg-amber-600 transition-all active:scale-95"
                                            >
                                                Schedule
                                            </button>
                                        </td>
                                    </tr>
                                )) : (
                                    <tr>
                                        <td colSpan="3" className="px-6 py-12 text-center text-slate-400 font-medium">
                                            {loadingTasks ? <Loader2 className="animate-spin mx-auto text-indigo-500" /> : 'All clear! No pending requests.'}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            {/* Welcome Card */}
            <div className="card-premium bg-gradient-to-br from-indigo-600 to-purple-700 text-white border-0 overflow-hidden relative">
                <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl"></div>
                <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8 p-4">
                    <div className="space-y-4 text-center md:text-left">
                        <h2 className="text-3xl font-black tracking-tight">Workflow Overview</h2>
                        <p className="text-indigo-100 font-medium max-w-md">
                            Manage patient intakes and doctor schedules across {doctors.length} assigned clinical profiles.
                        </p>
                        <div className="flex items-center justify-center md:justify-start gap-4 pt-2">
                            <button
                                onClick={() => window.location.href = '/assistant/tasks'}
                                className="bg-white text-indigo-600 px-6 py-3 rounded-2xl font-black text-sm hover:bg-indigo-50 transition-all flex items-center gap-2 shadow-lg"
                            >
                                Review Tasks
                                <ChevronRight size={16} />
                            </button>
                        </div>
                    </div>
                    <div className="w-48 h-48 bg-white/10 rounded-[3rem] flex items-center justify-center backdrop-blur-md border border-white/20 animate-float">
                        <LayoutDashboard size={80} className="text-white/80" />
                    </div>
                </div>
            </div>

            {/* Managed Doctors List */}
            <div className="space-y-6">
                <h3 className="text-xl font-black text-slate-900 tracking-tight">Managed Doctors</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {doctors.map((doctor) => (
                        <div key={doctor.id} className="card-premium group hover:border-indigo-200 transition-all">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-all">
                                    <Stethoscope size={24} />
                                </div>
                                <div>
                                    <p className="font-black text-slate-900 leading-tight">{doctor.name}</p>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{doctor.specialization}</p>
                                </div>
                            </div>
                        </div>
                    ))}
                    {doctors.length === 0 && !loadingDoctors && (
                        <div className="col-span-full py-10 text-center bg-slate-50 rounded-3xl border border-dashed border-slate-200 text-slate-400">
                            No doctors assigned to your profile yet.
                        </div>
                    )}
                </div>
            </div>

            {/* Quick Booking Modal */}
            {isBookingModalOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 p-12 text-center">
                        <div className="w-20 h-20 bg-indigo-50 rounded-3xl flex items-center justify-center text-indigo-600 mx-auto mb-6">
                            <Calendar size={40} />
                        </div>
                        <h2 className="text-2xl font-black text-slate-900 mb-2">Internal Booking Tool</h2>
                        <p className="text-slate-500 font-medium mb-8">
                            Internal direct-booking is being synchronized with the blockchain scheduling engine. Please use the **Tasks** queue to process doctor-requested follow-ups.
                        </p>
                        <div className="flex flex-col gap-3">
                            <button
                                onClick={() => window.location.href = '/assistant/tasks'}
                                className="w-full btn-primary py-4 rounded-2xl font-black text-sm"
                            >
                                Open Tasks Queue
                            </button>
                            <button
                                onClick={() => setIsBookingModalOpen(false)}
                                className="w-full bg-slate-100 text-slate-600 py-4 rounded-2xl font-black text-sm hover:bg-slate-200 transition-all"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add Patient Modal */}
            {isInviteModalOpen && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-[2.5rem] w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
                        <div className="p-8 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                            <div>
                                <h2 className="text-2xl font-black text-slate-900 tracking-tight">Add New Patient</h2>
                                <p className="text-sm font-medium text-slate-500 uppercase tracking-widest mt-1">Invitation Workflow</p>
                            </div>
                            <button onClick={() => setIsInviteModalOpen(false)} className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors">
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleInvite} className="p-8 space-y-6">
                            <div className="space-y-2">
                                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Full Name</label>
                                <div className="relative">
                                    <Users className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                                    <input
                                        required
                                        type="text"
                                        placeholder="John Doe"
                                        className="input-premium pl-12 py-3.5"
                                        value={formData.fullName}
                                        onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Email</label>
                                    <div className="relative">
                                        <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                                        <input
                                            required
                                            type="email"
                                            placeholder="patient@example.com"
                                            className="input-premium pl-12 py-3.5"
                                            value={formData.email}
                                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Phone</label>
                                    <div className="relative">
                                        <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                                        <input
                                            type="text"
                                            placeholder="+213 555..."
                                            className="input-premium pl-12 py-3.5"
                                            value={formData.phone}
                                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Assign Primary Doctor</label>
                                <div className="relative">
                                    <Stethoscope className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                                    <select
                                        required
                                        className="input-premium pl-12 py-3.5 appearance-none bg-white"
                                        value={formData.doctorId}
                                        onChange={(e) => setFormData({ ...formData, doctorId: e.target.value })}
                                    >
                                        <option value="">Select a Doctor</option>
                                        {doctors.map(d => (
                                            <option key={d.id} value={d.id}>{d.name} ({d.specialization})</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={submitting}
                                className="w-full btn-primary py-4 rounded-2xl flex items-center justify-center gap-3 shadow-xl shadow-indigo-100 disabled:opacity-70"
                            >
                                {submitting ? (
                                    <>
                                        <Loader2 className="animate-spin" size={20} />
                                        Sending Invite...
                                    </>
                                ) : (
                                    <>
                                        <UserPlus size={20} />
                                        Invite Patient to MediChain
                                    </>
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Schedule Modal */}
            <ScheduleModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onConfirm={handleConfirmSchedule}
                appointment={selectedTask?.appointment}
            />
        </div>
    );
};

export default AssistantDashboard;
