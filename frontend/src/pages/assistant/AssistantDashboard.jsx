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
    AlertTriangle,
    DoorOpen,
    Activity
} from 'lucide-react';
import api from '../../utils/api';
import ScheduleModal from '../../components/ScheduleModal';

const AssistantDashboard = () => {
    const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
    const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
    const [doctors, setDoctors] = useState(() => JSON.parse(localStorage.getItem('cache_assistant_doctors') || '[]'));
    const [loadingDoctors, setLoadingDoctors] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [formData, setFormData] = useState({
        fullName: '',
        email: '',
        phone: '',
        doctorId: '',
        roomId: '',
        selectedDevices: [],
        duration: '1h',
        patientProfileId: '', // For existing patient selection
        patientId: '', // Fallback for components still using this key
        selectionMode: 'new', // 'new' | 'existing'
        isWalkIn: false,
        walkInPatient: {
            name: '',
            phone: '',
            age: ''
        }
    });

    // ICU Admission State
    const [rooms, setRooms] = useState(() => JSON.parse(localStorage.getItem('cache_assistant_rooms') || '[]'));
    const [devices, setDevices] = useState([]);
    const [patients, setPatients] = useState(() => JSON.parse(localStorage.getItem('cache_assistant_patients') || '[]'));
    const [loadingRooms, setLoadingRooms] = useState(false);
    const [loadingDevices, setLoadingDevices] = useState(false);
    const [loadingPatients, setLoadingPatients] = useState(false);

    // Task Management State
    const [tasks, setTasks] = useState(() => JSON.parse(localStorage.getItem('cache_assistant_tasks') || '[]'));
    const [loadingTasks, setLoadingTasks] = useState(false);
    const [selectedTask, setSelectedTask] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);

    const refreshData = useCallback(async (isBackground = false) => {
        // Efficiency: Only poll when window is focused (if background poll)
        if (isBackground && document.visibilityState !== 'visible') return;

        try {
            if (!isBackground && doctors.length === 0) {
                setLoadingDoctors(true);
                setLoadingTasks(true);
                setLoadingRooms(true);
                setLoadingPatients(true);
            }

            const [doctorsRes, tasksRes, roomsRes, patientsRes] = await Promise.all([
                api.get('/assistant/doctors'),
                api.get('/assistant/tasks'),
                api.get('/admin/rooms'),
                api.get('/assistant/all-patients')
            ]);

            setDoctors(doctorsRes.data || []);
            setTasks(tasksRes.data || []);
            setRooms(roomsRes.data || []);
            setPatients(patientsRes.data || []);

            // Save to localStorage for FAST return visits
            localStorage.setItem('cache_assistant_doctors', JSON.stringify(doctorsRes.data || []));
            localStorage.setItem('cache_assistant_tasks', JSON.stringify(tasksRes.data || []));
            localStorage.setItem('cache_assistant_rooms', JSON.stringify(roomsRes.data || []));
            localStorage.setItem('cache_assistant_patients', JSON.stringify(patientsRes.data || []));
        } catch (err) {
            console.error("Error refreshing assistant data:", err);
        } finally {
            if (!isBackground) {
                setLoadingDoctors(false);
                setLoadingTasks(false);
                setLoadingRooms(false);
                setLoadingPatients(false);
            }
        }
    }, [setLoadingDoctors, setLoadingTasks, setDoctors, setTasks, doctors.length]);

    // Fetch devices when room changes
    useEffect(() => {
        if (formData.roomId) {
            const fetchDevices = async () => {
                setLoadingDevices(true);
                try {
                    const res = await api.get('/admin/iot/devices');
                    // Show all registered devices for this room so the assistant can select them
                    const roomDevices = res.data.filter(d => d.roomId === formData.roomId);
                    setDevices(roomDevices);
                } catch (err) {
                    console.error("Error fetching devices:", err);
                } finally {
                    setLoadingDevices(false);
                }
            };
            fetchDevices();
        } else {
            setDevices([]);
        }
    }, [formData.roomId]);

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

        // Minimal Validation
        if (formData.isWalkIn) {
            if (!formData.walkInPatient.name.trim()) {
                alert("Patient Name is required for Walk-in.");
                return;
            }
        } else if (formData.selectionMode === 'existing') {
            if (!formData.patientProfileId) {
                alert("Please select an existing patient.");
                return;
            }
        }

        try {
            setSubmitting(true);

            let patientProfileId = formData.patientProfileId || formData.patientId;

            // 1. Create/Invite patient if new
            if (formData.selectionMode === 'new') {
                const inviteRes = await api.post('/assistant/invite', {
                    fullName: formData.fullName,
                    email: formData.email,
                    phone: formData.phone,
                    doctorId: formData.doctorId
                });
                patientProfileId = inviteRes.data.id;
            }

            // 2. Create Admission Session
            const durationMap = {
                '30m': 30 * 60 * 1000,
                '1h': 60 * 60 * 1000,
                '6h': 6 * 60 * 60 * 1000,
                '24h': 24 * 60 * 60 * 1000
            };
            const endTime = new Date(Date.now() + (durationMap[formData.duration] || 3600000));

            // Build the session payload matching OpenSessionDto on the backend
            const payload = {
                doctorId: formData.doctorId,
                endTime: endTime.toISOString(),
            };

            // roomId only if selected (optional in UI, but required for admission logic)
            if (formData.roomId) {
                payload.roomId = formData.roomId;

                // Attach selected device UUIDs if any
                if (formData.selectedDevices.length > 0) {
                    payload.deviceIds = formData.selectedDevices;
                }
            }

            if (formData.isWalkIn) {
                payload.walkInPatient = {
                    name: formData.walkInPatient.name,
                    phone: formData.walkInPatient.phone,
                    age: formData.walkInPatient.age
                };
            } else {
                payload.patientProfileId = patientProfileId;
            }

            // Only attempt to open a session if a room was actually selected
            if (formData.roomId) {
                await api.post('/admin/iot/sessions/open', payload);
                alert("ICU Admission session started successfully!");
            } else {
                alert("Patient registered successfully (without ICU session).");
            }
            setIsInviteModalOpen(false);
            setFormData({
                fullName: '',
                email: '',
                phone: '',
                doctorId: '',
                roomId: '',
                selectedDevices: [],
                duration: '1h',
                patientProfileId: '',
                patientId: '',
                selectionMode: 'new',
                isWalkIn: false,
                walkInPatient: {
                    name: '',
                    phone: '',
                    age: ''
                }
            });
        } catch (err) {
            alert("Failed to start admission session: " + (err.response?.data?.message || err.message));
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
                    <div className="bg-white rounded-[2.5rem] w-full max-w-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[90vh]">
                        <div className="p-8 bg-slate-50 border-b border-slate-100 flex items-center justify-between shrink-0">
                            <div>
                                <h2 className="text-2xl font-black text-slate-900 tracking-tight">ICU Admission Setup</h2>
                                <p className="text-sm font-medium text-slate-500 uppercase tracking-widest mt-1">Patient + Room + IoT Context</p>
                            </div>
                            <button onClick={() => setIsInviteModalOpen(false)} className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors">
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleInvite} className="p-8 space-y-6 overflow-y-auto">
                            {/* Admission Mode Toggle */}
                            <div className="flex p-1.5 bg-slate-100 rounded-2xl">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFormData({
                                            ...formData,
                                            selectionMode: 'new',
                                            isWalkIn: false,
                                            fullName: '',
                                            email: '',
                                            phone: '',
                                            patientProfileId: '',
                                            patientId: ''
                                        });
                                    }}
                                    className={`flex-1 py-3 px-4 rounded-xl font-bold text-sm transition-all ${formData.selectionMode === 'new' && !formData.isWalkIn ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                                >
                                    New Patient Invite
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFormData({
                                            ...formData,
                                            selectionMode: 'existing',
                                            isWalkIn: false,
                                            fullName: '',
                                            email: '',
                                            phone: '',
                                            patientProfileId: '',
                                            patientId: ''
                                        });
                                    }}
                                    className={`flex-1 py-3 px-4 rounded-xl font-bold text-sm transition-all ${formData.selectionMode === 'existing' && !formData.isWalkIn ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                                >
                                    Existing Patient
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFormData({
                                            ...formData,
                                            isWalkIn: true,
                                            selectionMode: 'new',
                                            fullName: '',
                                            email: '',
                                            phone: '',
                                            patientProfileId: '',
                                            patientId: '',
                                            walkInPatient: { name: '', phone: '', age: '' }
                                        });
                                    }}
                                    className={`flex-1 py-3 px-4 rounded-xl font-bold text-sm transition-all ${formData.isWalkIn ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                                >
                                    Register Walk-in Patient
                                </button>
                            </div>

                            {formData.isWalkIn ? (
                                <div className="space-y-6 animate-in slide-in-from-top-4 fade-in duration-300">
                                    <div className="space-y-2">
                                        <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1 text-emerald-600">Walk-in Patient (No Account Required)</label>
                                        <div className="relative">
                                            <Users className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-300" size={18} />
                                            <input
                                                required
                                                type="text"
                                                placeholder="Full Name"
                                                className="input-premium pl-12 py-3.5 border-emerald-100 focus:border-emerald-500"
                                                value={formData.walkInPatient.name}
                                                onChange={(e) => setFormData({ 
                                                    ...formData, 
                                                    walkInPatient: { ...formData.walkInPatient, name: e.target.value },
                                                    fullName: e.target.value // Keep fullName synced for potential legacy use
                                                })}
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Phone (Optional)</label>
                                            <div className="relative">
                                                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                                                <input
                                                    type="text"
                                                    placeholder="Phone"
                                                    className="input-premium pl-12 py-3.5"
                                                    value={formData.walkInPatient.phone}
                                                    onChange={(e) => setFormData({ 
                                                        ...formData, 
                                                        walkInPatient: { ...formData.walkInPatient, phone: e.target.value },
                                                        phone: e.target.value 
                                                    })}
                                                />
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Age (Optional)</label>
                                            <div className="relative">
                                                <Activity className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                                                <input
                                                    type="number"
                                                    placeholder="Age"
                                                    className="input-premium pl-12 py-3.5"
                                                    value={formData.walkInPatient.age}
                                                    onChange={(e) => setFormData({ 
                                                        ...formData, 
                                                        walkInPatient: { ...formData.walkInPatient, age: e.target.value } 
                                                    })}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : formData.selectionMode === 'new' ? (
                                <div className="space-y-6 animate-in slide-in-from-left-4 fade-in duration-300">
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
                                </div>
                            ) : (
                                <div className="space-y-2 animate-in slide-in-from-right-4 fade-in duration-300">
                                    <div className="flex items-center justify-between ml-1">
                                        <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Search Patient</label>
                                        <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest bg-indigo-50 px-2 py-0.5 rounded-full">Managed Patients Only</span>
                                    </div>
                                    <div className="relative">
                                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                                        <select
                                            required
                                            className="input-premium pl-12 py-3.5 appearance-none bg-white font-bold"
                                            value={formData.patientProfileId || formData.patientId}
                                            onChange={(e) => {
                                                const pId = e.target.value;
                                                const patient = patients.find(p => p.id === pId);
                                                const update = { patientProfileId: pId, patientId: pId };
                                                // Auto-select the doctor that manages this patient if found
                                                if (patient) {
                                                    const doc = doctors.find(d => d.name === patient.doctorName);
                                                    if (doc) update.doctorId = doc.id;
                                                }
                                                setFormData({ ...formData, ...update });
                                            }}
                                        >
                                            <option value="">Select an existing patient...</option>
                                            {patients.map(p => (
                                                <option key={p.id} value={p.id}>{p.patientName} ({p.phone || 'No Phone'})</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            )}

                            {/* ─── Session Context: Doctor · Room · Devices ─── */}
                            <div className="space-y-5 border-t border-slate-100 pt-6">

                                {/* Doctor */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between ml-1">
                                        <label className="text-xs font-black text-slate-400 uppercase tracking-widest">Primary Doctor</label>
                                        <span className="text-[10px] font-bold text-amber-500 uppercase tracking-widest bg-amber-50 px-2 py-0.5 rounded-full">Your Assigned Doctors</span>
                                    </div>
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

                                {/* Room (required by backend) */}
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between ml-1">
                                        <label className="text-xs font-black text-slate-400 uppercase tracking-widest">ICU Room</label>
                                        <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest bg-indigo-50 px-2 py-0.5 rounded-full">Required</span>
                                    </div>
                                    <div className="relative">
                                        <DoorOpen className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} />
                                        <select
                                            className="input-premium pl-12 py-3.5 appearance-none bg-white font-bold"
                                            value={formData.roomId}
                                            onChange={(e) => setFormData({ ...formData, roomId: e.target.value, selectedDevices: [] })}
                                        >
                                            <option value="">Select a Room (Optional)</option>
                                            {rooms.map(r => (
                                                <option key={r.id} value={r.id}>{r.name || `Room ${r.id.slice(0, 8)}`}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                {/* Devices – shown only when a room is selected */}
                                {formData.roomId && (
                                    <div className="space-y-2 animate-in slide-in-from-top-2 duration-300">
                                        <div className="flex items-center justify-between ml-1">
                                            <label className="text-xs font-black text-slate-400 uppercase tracking-widest text-indigo-600">Available IoT Devices</label>
                                            {loadingDevices && <Loader2 size={14} className="animate-spin text-indigo-400" />}
                                            {!loadingDevices && devices.length === 0 && (
                                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50 px-2 py-0.5 rounded-full">No active devices in this room</span>
                                            )}
                                        </div>
                                        {devices.length > 0 && (
                                            <div className="rounded-[2rem] border border-indigo-100 bg-indigo-50/30 p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-56 overflow-y-auto custom-scrollbar">
                                                {devices.map(dev => (
                                                    <label
                                                        key={dev.id}
                                                        className={`flex items-center gap-3 p-4 rounded-2xl cursor-pointer border-2 transition-all ${
                                                            formData.selectedDevices.includes(dev.id)
                                                                ? 'bg-white border-indigo-500 text-indigo-700 shadow-md scale-[1.02]'
                                                                : 'bg-white/50 border-white text-slate-600 hover:border-indigo-200'
                                                        }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            className="accent-indigo-600 w-5 h-5 rounded-lg"
                                                            checked={formData.selectedDevices.includes(dev.id)}
                                                            onChange={(e) => {
                                                                const newSel = e.target.checked
                                                                    ? [...formData.selectedDevices, dev.id]
                                                                    : formData.selectedDevices.filter(id => id !== dev.id);
                                                                setFormData({ ...formData, selectedDevices: newSel });
                                                            }}
                                                        />
                                                        <div className="min-w-0">
                                                            <p className="text-sm font-black leading-none truncate mb-1">{dev.deviceName || dev.deviceId}</p>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="text-[9px] font-black uppercase tracking-tighter text-indigo-400 bg-indigo-50 px-1.5 py-0.5 rounded-md">
                                                                    {dev.deviceType}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </label>
                                                ))}
                                            </div>
                                        )}
                                        <p className="text-[10px] text-slate-400 font-medium ml-1">Select devices to stream telemetry once patient session starts</p>
                                    </div>
                                )}

                            </div>

                            <button
                                type="submit"
                                disabled={
                                    submitting || 
                                    !formData.doctorId ||
                                    (formData.isWalkIn ? !formData.walkInPatient.name.trim() : 
                                     formData.selectionMode === 'new' ? (!formData.fullName.trim() || !formData.email.trim()) : 
                                     (!formData.patientProfileId && !formData.patientId))
                                }
                                className="w-full btn-primary py-4 rounded-2xl flex items-center justify-center gap-3 shadow-xl shadow-indigo-100 disabled:opacity-70 disabled:cursor-not-allowed mt-4"
                            >
                                {submitting ? (
                                    <>
                                        <Loader2 className="animate-spin" size={20} />
                                        Syncing Medical Data...
                                    </>
                                ) : (
                                    <>
                                        <Activity size={20} />
                                        Authorize & Start Session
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
