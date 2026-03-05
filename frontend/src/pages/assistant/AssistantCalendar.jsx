import React, { useState, useEffect, useCallback } from 'react';
import { Calendar as BigCalendar, momentLocalizer } from 'react-big-calendar';
import moment from 'moment';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import '../../styles/assistant-calendar.css';
import {
    Stethoscope,
    Calendar,
    Clock,
    Loader2,
    AlertCircle,
    User,
    ChevronRight,
    CheckCircle,
    X,
    ClipboardList,
    ArrowRight,
    Sparkles,
    Bell
} from 'lucide-react';
import api from '../../utils/api';

const localizer = momentLocalizer(moment);

// ─── Custom Event Styling ────────────────────────────────────────────────────
const eventStyleGetter = (event) => {
    const baseStyle = {
        borderRadius: '12px',
        padding: '4px 8px',
        border: 'none',
        fontSize: '11px',
        fontWeight: '800',
        letterSpacing: '0.02em',
    };

    if (event.status === 'CONFIRMED') {
        return { style: { ...baseStyle, background: 'linear-gradient(135deg, #10b981, #059669)', color: '#fff' } };
    }
    if (event.status === 'SCHEDULED') {
        return { style: { ...baseStyle, background: 'linear-gradient(135deg, #6366f1, #4f46e5)', color: '#fff' } };
    }
    if (event.status === 'COMPLETED') {
        return { style: { ...baseStyle, background: '#e2e8f0', color: '#64748b' } };
    }
    return { style: { ...baseStyle, background: '#fef3c7', color: '#92400e' } };
};

// ─── Custom Toolbar ──────────────────────────────────────────────────────────
const CustomToolbar = ({ label, onNavigate, onView, view }) => (
    <div className="flex items-center justify-between px-2 py-4">
        <div className="flex items-center gap-2">
            <button onClick={() => onNavigate('TODAY')} className="px-4 py-2 bg-indigo-50 text-indigo-700 rounded-xl text-xs font-black hover:bg-indigo-100 transition-all">Today</button>
            <button onClick={() => onNavigate('PREV')} className="px-3 py-2 bg-slate-50 text-slate-600 rounded-xl text-xs font-bold hover:bg-slate-100 transition-all">‹</button>
            <button onClick={() => onNavigate('NEXT')} className="px-3 py-2 bg-slate-50 text-slate-600 rounded-xl text-xs font-bold hover:bg-slate-100 transition-all">›</button>
        </div>
        <h2 className="text-lg font-black text-slate-900 tracking-tight">{label}</h2>
        <div className="flex items-center gap-1 bg-slate-50 rounded-xl p-1">
            {['week', 'day', 'agenda'].map(v => (
                <button
                    key={v}
                    onClick={() => onView(v)}
                    className={`px-4 py-2 rounded-lg text-xs font-black transition-all capitalize ${view === v ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                    {v}
                </button>
            ))}
        </div>
    </div>
);

// ═══════════════════════════════════════════════════════════════════════════════
// ─── MAIN COMPONENT ──────────────────────────────────────────────────────────
// ═══════════════════════════════════════════════════════════════════════════════
const AssistantCalendar = () => {
    // ─── State ─────────────────────────────────────────────────────────
    const [doctors, setDoctors] = useState([]);
    const [selectedDoctor, setSelectedDoctor] = useState(null);
    const [calendarEvents, setCalendarEvents] = useState([]);
    const [pendingRequests, setPendingRequests] = useState([]);
    const [loadingDoctors, setLoadingDoctors] = useState(true);
    const [loadingEvents, setLoadingEvents] = useState(false);
    const [loadingPending, setLoadingPending] = useState(false);

    // Schedule Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalAppointment, setModalAppointment] = useState(null);
    const [modalDate, setModalDate] = useState('');
    const [scheduling, setScheduling] = useState(false);
    const [modalError, setModalError] = useState('');

    // ─── Fetch Doctors ─────────────────────────────────────────────────
    useEffect(() => {
        const fetchDoctors = async () => {
            try {
                setLoadingDoctors(true);
                const res = await api.get('/assistant/doctors');
                const docs = res.data || [];
                setDoctors(docs);
                if (docs.length > 0) setSelectedDoctor(docs[0]);
            } catch (err) {
                console.error('[Calendar] Failed to load doctors:', err);
            } finally {
                setLoadingDoctors(false);
            }
        };
        fetchDoctors();
    }, []);

    // ─── Fetch Calendar Events for Selected Doctor ─────────────────────
    const fetchEventsForDoctor = useCallback(async (doctorId) => {
        if (!doctorId) return;
        try {
            setLoadingEvents(true);
            const [scheduledRes, confirmedRes] = await Promise.all([
                api.get('/appointments', { params: { doctorId, status: 'SCHEDULED' } }),
                api.get('/appointments', { params: { doctorId, status: 'CONFIRMED' } })
            ]);

            const allEvents = [...(scheduledRes.data || []), ...(confirmedRes.data || [])];
            const events = allEvents.map(appt => ({
                id: appt.id,
                title: `${appt.patient?.name || 'Patient'} — ${appt.status}`,
                start: new Date(appt.scheduledDate || appt.requestedDate),
                end: moment(appt.scheduledDate || appt.requestedDate).add(30, 'minutes').toDate(),
                status: appt.status,
                patient: appt.patient,
                raw: appt
            }));
            setCalendarEvents(events);
        } catch (err) {
            console.error('[Calendar] Failed to fetch events:', err);
        } finally {
            setLoadingEvents(false);
        }
    }, []);

    // ─── Fetch Pending Requests for Selected Doctor ────────────────────
    const fetchPendingForDoctor = useCallback(async (doctorId) => {
        if (!doctorId) return;
        try {
            setLoadingPending(true);
            const res = await api.get('/appointments', { params: { doctorId, status: 'PENDING_REQUEST' } });
            setPendingRequests(res.data || []);
        } catch (err) {
            console.error('[Calendar] Failed to fetch pending:', err);
        } finally {
            setLoadingPending(false);
        }
    }, []);

    // ─── Reload Data When Doctor Changes ───────────────────────────────
    useEffect(() => {
        if (!selectedDoctor) return;

        const refreshData = async (isBackground = false) => {
            // Efficiency: Only poll when window is focused (if background poll)
            if (isBackground && document.visibilityState !== 'visible') return;

            // Run both fetches
            await Promise.all([
                fetchEventsForDoctor(selectedDoctor.id),
                fetchPendingForDoctor(selectedDoctor.id)
            ]);
        };

        // Initial fetch
        refreshData(false);

        // Poll every 5 seconds
        const intervalId = setInterval(() => refreshData(true), 5000);

        return () => clearInterval(intervalId);
    }, [selectedDoctor, fetchEventsForDoctor, fetchPendingForDoctor]);

    // ─── Handle Calendar Slot Click ────────────────────────────────────
    const handleSlotSelect = (slotInfo) => {
        if (pendingRequests.length === 0) return;
        // Open modal to schedule the first pending request at this time
        setModalAppointment(pendingRequests[0]);
        setModalDate(moment(slotInfo.start).format('YYYY-MM-DDTHH:mm'));
        setModalError('');
        setIsModalOpen(true);
    };

    // ─── Handle Pending Request Click ──────────────────────────────────
    const handlePendingClick = (request) => {
        setModalAppointment(request);
        setModalDate('');
        setModalError('');
        setIsModalOpen(true);
    };

    // ─── Handle Event Click ────────────────────────────────────────────
    const handleEventClick = (event) => {
        // Future: show detail view. For now just log.
        console.log('[Calendar] Event clicked:', event.raw);
    };

    // ─── Schedule Appointment ──────────────────────────────────────────
    const handleConfirmSchedule = async () => {
        if (!modalDate) {
            setModalError('Please select a date and time.');
            return;
        }
        if (new Date(modalDate) < new Date()) {
            setModalError('Cannot schedule in the past.');
            return;
        }

        try {
            setScheduling(true);
            await api.put(`/appointments/${modalAppointment.id}/schedule`, {
                appointment_date: modalDate
            });
            setIsModalOpen(false);
            setModalAppointment(null);
            // Refresh both lists
            fetchEventsForDoctor(selectedDoctor.id);
            fetchPendingForDoctor(selectedDoctor.id);
        } catch (err) {
            console.error('[Calendar] Schedule failed:', err);
            setModalError(err.response?.data?.message || err.message);
        } finally {
            setScheduling(false);
        }
    };

    // ═══════════════════════════════════════════════════════════════════
    // ─── RENDER ────────────────────────────────────────────────────────
    // ═══════════════════════════════════════════════════════════════════

    if (loadingDoctors) {
        return (
            <div className="flex items-center justify-center p-20">
                <Loader2 className="animate-spin text-indigo-600" size={40} />
            </div>
        );
    }

    return (
        <div className="animate-fade-in">
            {/* Page Header */}
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">Schedule Manager</h1>
                    <p className="text-slate-500 font-medium">Manage appointments for your assigned doctors</p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 text-xs font-bold">
                        <span className="w-3 h-3 rounded-full bg-indigo-500 inline-block"></span> Scheduled
                        <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block ml-3"></span> Confirmed
                        <span className="w-3 h-3 rounded-full bg-amber-300 inline-block ml-3"></span> Pending
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-12 gap-6" style={{ minHeight: '75vh' }}>
                {/* ─── LEFT SIDEBAR: Doctor Tabs ─────────────────────────── */}
                <div className="col-span-12 lg:col-span-2 space-y-3">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Doctors</p>
                    {doctors.map(doc => (
                        <button
                            key={doc.id}
                            onClick={() => setSelectedDoctor(doc)}
                            className={`w-full text-left p-4 rounded-2xl transition-all group border ${selectedDoctor?.id === doc.id
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-lg shadow-indigo-200'
                                : 'bg-white text-slate-700 border-slate-100 hover:border-indigo-200 hover:bg-indigo-50/50'
                                }`}
                        >
                            <div className="flex items-center gap-3">
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${selectedDoctor?.id === doc.id ? 'bg-white/20' : 'bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100'
                                    }`}>
                                    <Stethoscope size={18} />
                                </div>
                                <div className="min-w-0">
                                    <p className="font-black text-sm truncate">{doc.name}</p>
                                    <p className={`text-[10px] font-bold uppercase tracking-widest truncate ${selectedDoctor?.id === doc.id ? 'text-indigo-200' : 'text-slate-400'
                                        }`}>{doc.specialization}</p>
                                </div>
                            </div>
                        </button>
                    ))}
                    {doctors.length === 0 && (
                        <div className="text-center py-8 text-slate-400 text-sm">
                            <AlertCircle size={24} className="mx-auto mb-2 opacity-40" />
                            No doctors assigned
                        </div>
                    )}
                </div>

                {/* ─── CENTER: Calendar ──────────────────────────────────── */}
                <div className="col-span-12 lg:col-span-7">
                    <div className="card-premium p-0 overflow-hidden h-full" style={{ minHeight: '70vh' }}>
                        {loadingEvents ? (
                            <div className="flex items-center justify-center h-full">
                                <Loader2 className="animate-spin text-indigo-400" size={32} />
                            </div>
                        ) : (
                            <div className="assistant-calendar-wrapper" style={{ height: '100%' }}>
                                <BigCalendar
                                    localizer={localizer}
                                    events={calendarEvents}
                                    startAccessor="start"
                                    endAccessor="end"
                                    defaultView="week"
                                    views={['week', 'day', 'agenda']}
                                    step={30}
                                    timeslots={1}
                                    min={new Date(2026, 0, 1, 7, 0)}
                                    max={new Date(2026, 0, 1, 20, 0)}
                                    selectable
                                    onSelectSlot={handleSlotSelect}
                                    onSelectEvent={handleEventClick}
                                    eventPropGetter={eventStyleGetter}
                                    components={{ toolbar: CustomToolbar }}
                                    style={{ height: '100%', minHeight: '65vh', padding: '0 16px 16px' }}
                                />
                            </div>
                        )}
                    </div>
                </div>

                {/* ─── RIGHT SIDEBAR: Pending Requests ──────────────────── */}
                <div className="col-span-12 lg:col-span-3 space-y-4">
                    <div className="card-premium p-0 overflow-hidden h-full flex flex-col">
                        {/* Sidebar Header */}
                        <div className="p-5 bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-100">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 bg-amber-500 text-white rounded-xl flex items-center justify-center shadow-lg shadow-amber-200">
                                        <Bell size={18} />
                                    </div>
                                    <div>
                                        <p className="font-black text-slate-900 text-sm">Pending Requests</p>
                                        <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest">
                                            {pendingRequests.length} awaiting
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Request List */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-3">
                            {loadingPending ? (
                                <div className="flex items-center justify-center py-12">
                                    <Loader2 className="animate-spin text-amber-400" size={24} />
                                </div>
                            ) : pendingRequests.length > 0 ? (
                                pendingRequests.map(req => (
                                    <button
                                        key={req.id}
                                        onClick={() => handlePendingClick(req)}
                                        className="w-full text-left p-4 rounded-2xl bg-white border border-slate-100 hover:border-amber-200 hover:shadow-lg hover:shadow-amber-50 transition-all group"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex items-start gap-3 min-w-0">
                                                <div className="w-9 h-9 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5">
                                                    <User size={16} />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-black text-slate-900 text-sm truncate">
                                                        {req.patient?.name || 'Unknown'}
                                                    </p>
                                                    <p className="text-[10px] text-slate-500 font-medium line-clamp-2 mt-0.5">
                                                        {req.notes || 'Follow-up requested'}
                                                    </p>
                                                    <p className="text-[10px] text-amber-600 font-bold mt-1.5 flex items-center gap-1">
                                                        <Clock size={10} />
                                                        {moment(req.requestedDate).format('MMM D, YYYY')}
                                                    </p>
                                                </div>
                                            </div>
                                            <ArrowRight size={16} className="text-slate-300 group-hover:text-amber-500 transition-colors flex-shrink-0 mt-1" />
                                        </div>
                                    </button>
                                ))
                            ) : (
                                <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                                    <Sparkles size={32} className="mb-3 opacity-30" />
                                    <p className="font-bold text-sm">All Clear!</p>
                                    <p className="text-xs mt-1">No pending requests</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* ─── SCHEDULE MODAL ────────────────────────────────────────── */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            {isModalOpen && modalAppointment && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
                    <div className="bg-white w-full max-w-lg rounded-[3rem] shadow-2xl overflow-hidden border border-slate-100">
                        {/* Modal Header */}
                        <div className="p-8 pb-0 flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <div className="p-4 bg-indigo-50 text-indigo-600 rounded-2xl">
                                    <Calendar size={28} />
                                </div>
                                <div>
                                    <h3 className="text-2xl font-black text-slate-900 tracking-tight">Schedule Appointment</h3>
                                    <p className="text-slate-500 font-medium text-sm">Assign a time slot</p>
                                </div>
                            </div>
                            <button
                                onClick={() => { setIsModalOpen(false); setModalAppointment(null); }}
                                className="p-3 text-slate-400 hover:text-slate-900 hover:bg-slate-50 rounded-2xl transition-all"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <div className="p-8 space-y-8">
                            {/* Context Info */}
                            <div className="bg-slate-50 rounded-[2rem] p-6 border border-slate-100">
                                <div className="grid grid-cols-2 gap-6">
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Patient</p>
                                        <div className="flex items-center gap-2">
                                            <User size={14} className="text-indigo-500" />
                                            <p className="font-bold text-slate-800">{modalAppointment.patient?.name || 'TBD'}</p>
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Doctor</p>
                                        <div className="flex items-center gap-2">
                                            <Stethoscope size={14} className="text-emerald-500" />
                                            <p className="font-bold text-slate-800">{selectedDoctor?.name || 'Unknown'}</p>
                                        </div>
                                    </div>
                                    <div className="col-span-2 space-y-1">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Request Notes</p>
                                        <p className="text-sm text-slate-600 font-medium">{modalAppointment.notes || 'No notes provided'}</p>
                                    </div>
                                </div>
                            </div>

                            {/* Date/Time Picker */}
                            <div className="space-y-4">
                                <label className="text-sm font-black text-slate-900 ml-1 flex items-center gap-2">
                                    <Clock size={16} className="text-indigo-600" />
                                    Select Date & Time
                                </label>
                                <input
                                    type="datetime-local"
                                    value={modalDate}
                                    onChange={(e) => { setModalDate(e.target.value); setModalError(''); }}
                                    className={`w-full p-5 bg-slate-50 border-2 rounded-[1.5rem] font-bold text-slate-800 transition-all outline-none focus:bg-white focus:ring-4 focus:ring-indigo-500/10 ${modalError ? 'border-red-200 focus:border-red-500' : 'border-slate-100 focus:border-indigo-600'
                                        }`}
                                />
                                {modalError && (
                                    <div className="flex items-center gap-2 text-red-500 text-xs font-bold ml-1">
                                        <AlertCircle size={14} />
                                        {modalError}
                                    </div>
                                )}
                            </div>

                            {/* Actions */}
                            <div className="flex gap-4 pt-4 border-t border-slate-100">
                                <button
                                    onClick={() => { setIsModalOpen(false); setModalAppointment(null); }}
                                    disabled={scheduling}
                                    className="flex-1 py-5 rounded-[1.5rem] bg-white border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-all active:scale-95"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleConfirmSchedule}
                                    disabled={scheduling}
                                    className="flex-1 py-5 rounded-[1.5rem] bg-indigo-600 text-white font-black shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-60"
                                >
                                    {scheduling ? (
                                        <><Loader2 className="animate-spin" size={18} /> Scheduling...</>
                                    ) : (
                                        <><CheckCircle size={18} /> Confirm Slot</>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AssistantCalendar;
