import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    User, Mail, Phone, Search, Loader2, FileText,
    CalendarPlus, X, Clock, AlertCircle, CheckCircle, Stethoscope
} from 'lucide-react';
import api from '../../utils/api';
import BlockchainLoader from '../../components/ui/BlockchainLoader';
import { useBlockchainOperation } from '../../hooks/useBlockchainOperation';

const DoctorPatients = () => {
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();
    const [patients, setPatients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    // ─── Appointment Request Modal State ─────────────────────────────
    const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
    const [selectedPatient, setSelectedPatient] = useState(null);
    const [requestForm, setRequestForm] = useState({
        notes: '',
        priority: 'NORMAL',
        suggestedDate: '',
        timeframe: '1_WEEK'
    });
    const [submitting, setSubmitting] = useState(false);

    const bookingOp = useBlockchainOperation({
        steps: ["Checking availability...", "Recording on blockchain...", "Confirming appointment..."],
        operationLabel: "Booking Appointment"
    });

    useEffect(() => {
        let isMounted = true;
        const fetchPatients = async () => {
            if (document.visibilityState !== 'visible') return;
            try {
                const response = await api.get('/doctors/my-patients');
                if (isMounted) {
                    setPatients(response.data || []);
                    setLoading(false);
                }
            } catch (err) {
                console.error("Error fetching patients:", err?.response?.status, err?.response?.data);
                if (isMounted) setLoading(false);
            }
        };

        // Initial fetch
        fetchPatients();

        // Poll every 5 seconds
        const intervalId = setInterval(fetchPatients, 5000);

        return () => {
            isMounted = false;
            clearInterval(intervalId);
        };
    }, []);

    const filteredPatients = patients.filter(p =>
        p.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.walletAddress?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const formatLastVisit = (patient) => {
        const value = patient?.lastVisit || patient?.lastVisitDate || patient?.updatedAt;
        if (!value) return t('patients_page.common.not_available');
        try {
            return new Date(value).toLocaleDateString(i18n.language);
        } catch {
            return t('patients_page.common.not_available');
        }
    };

    // ─── Open Request Modal ──────────────────────────────────────────
    const openRequestModal = (patient) => {
        setSelectedPatient(patient);
        setRequestForm({ notes: '', priority: 'NORMAL', suggestedDate: '', timeframe: '1_WEEK' });
        setIsRequestModalOpen(true);
    };

    // ─── Submit Appointment Request ──────────────────────────────────
    const handleSubmitRequest = async () => {
        if (!requestForm.notes.trim()) {
            alert('Please provide a reason for the appointment.');
            return;
        }

        try {
            await bookingOp.execute(async () => {
                // pId is the canonical patientProfileId (referenced as userId)
                const pId = selectedPatient.userId || selectedPatient.id || selectedPatient.walletAddress;
                const response = await api.post('/appointments/request', {
                    patientProfileId: pId,
                    patientId: pId, // Keep patientId only as fallback
                    suggestedDate: requestForm.suggestedDate || new Date().toISOString(),
                    notes: requestForm.notes,
                    priority: requestForm.priority,
                    timeframe: requestForm.timeframe
                });

                console.log('[APPOINTMENT FLOW]', JSON.stringify({
                    doctorId: null,
                    patientProfileId: pId,
                    appointmentId: response.data?.id || response.data?.appointmentId || null,
                    responseStatus: response.status,
                }));
            });
            setIsRequestModalOpen(false);
            setSelectedPatient(null);
            alert('Appointment request sent to assistant successfully.');
        } catch (err) {
            console.error('[DoctorPatients] Request failed:', err);
            alert(`Failed to request appointment: ${err.response?.data?.message || err.message}`);
        }
    };

    const sessionOp = useBlockchainOperation({
        steps: ["Opening session...", "Registering on-chain...", "Session active"],
        operationLabel: "Starting Admission Session"
    });

    const handleStartConsultation = async (patient) => {
        try {
            await sessionOp.execute(async () => {
                // patient.id is the canonical PatientProfile.id expected by the backend.
                const pId = patient.id || patient.patientProfileId || patient.userId || patient.walletAddress;
                const response = await api.post('/appointments/walk-in', {
                    patientProfileId: pId,
                    patientId: pId // Keep patientId only as fallback
                });

                const appointmentId = response.data?.appointmentId || response.data?.id;
                console.log('[APPOINTMENT FLOW]', JSON.stringify({
                    doctorId: null,
                    patientProfileId: pId,
                    appointmentId: appointmentId || null,
                    responseStatus: response.status,
                }));
                navigate(`/doctor/consultation/${appointmentId}`);
            });
        } catch (err) {
            console.error('[DoctorPatients] Walk-in creation failed:', err);
            alert(`Failed to start consultation: ${err.response?.data?.message || err.message}`);
        }
    };
    // ─── Loading ─────────────────────────────────────────────────────
    if (loading) {
        return (
            <div className="flex items-center justify-center p-20">
                <Loader2 className="animate-spin text-indigo-600" size={40} />
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in">
            <BlockchainLoader {...bookingOp} isVisible={bookingOp.isLoading} />
            <BlockchainLoader {...sessionOp} isVisible={sessionOp.isLoading} />
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">{t('patients_page.title')}</h1>
                    <p className="text-slate-500">{t('patients_page.subtitle')}</p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative">
                        <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        <input
                            type="text"
                            placeholder={t('patients_page.search_placeholder')}
                            className="input-premium ps-10 py-2 w-64"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>
            </div>

            {/* Patients Table */}
            <div className="card-premium overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-start border-collapse">
                        <thead>
                            <tr className="bg-slate-50 border-b border-slate-100">
                                <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">Patient</th>
                                <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">Contact</th>
                                <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">{t('patients_page.details.medical_details')}</th>
                                <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">Status</th>
                                <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {filteredPatients.length > 0 ? (
                                filteredPatients.map((patient) => (
                                    <tr
                                        key={patient.id}
                                        className="hover:bg-indigo-50/30 transition-colors group"
                                    >
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600 font-bold border border-indigo-100">
                                                    {patient.name?.charAt(0) || 'P'}
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-800">{patient.name}</p>
                                                    <p className="text-xs text-slate-400">ID: {patient.userId?.substring(0, 8)}...</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2 text-sm text-slate-600">
                                                    <Mail size={14} className="text-slate-400" />
                                                    {patient.email}
                                                </div>
                                                <div className="flex items-center gap-2 text-sm text-slate-600">
                                                    <Phone size={14} className="text-slate-400" />
                                                    {patient.phone || 'N/A'}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="px-2 py-1 bg-red-50 text-red-600 rounded text-[10px] font-bold border border-red-100">
                                                    {patient.bloodType || t('patients_page.common.unknown')}
                                                </span>
                                                {patient.allergies && (
                                                    <span className="px-2 py-1 bg-amber-50 text-amber-600 rounded text-[10px] font-bold border border-amber-100">
                                                        {t('patients_page.details.has_allergies')}
                                                    </span>
                                                )}
                                                <span className="px-2 py-1 bg-slate-50 text-slate-600 rounded text-[10px] font-semibold border border-slate-200">
                                                    {t('patients_page.details.last_visit')}: {formatLastVisit(patient)}
                                                </span>
                                                <span className="px-2 py-1 bg-slate-50 text-slate-600 rounded text-[10px] font-semibold border border-slate-200">
                                                    {t('patients_page.details.condition')}: {patient.condition || patient.currentCondition || t('patients_page.common.not_available')}
                                                </span>
                                                <span className="px-2 py-1 bg-slate-50 text-slate-600 rounded text-[10px] font-semibold border border-slate-200">
                                                    {t('patients_page.details.age_gender')}: {patient.age || t('patients_page.common.not_available')}/{patient.gender || t('patients_page.common.not_available')}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${patient.status === 'ACTIVE'
                                                ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                                                : 'bg-amber-50 text-amber-600 border border-amber-100'
                                                }`}>
                                                {patient.status}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2">
                                                {/* PRIMARY: Start Consultation — visible for all patients */}
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleStartConsultation(patient);
                                                    }}
                                                    className="px-3 py-2 bg-emerald-600 text-white text-[10px] font-bold rounded-xl hover:bg-emerald-700 transition-all flex items-center gap-2 whitespace-nowrap active:scale-95 shadow-sm"
                                                >
                                                    <Stethoscope size={14} />
                                                    {t('patients_page.actions.start_consultation')}
                                                </button>
                                                {/* SECONDARY: View History */}
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        // Use patientProfileId (canonical userId) for navigation
                                                        const pId = patient.userId || patient.id || patient.walletAddress;
                                                        navigate(`/doctor/records?patientProfileId=${pId}`);
                                                    }}
                                                    className="px-3 py-2 bg-white text-indigo-600 border border-indigo-200 text-[10px] font-bold rounded-xl hover:bg-indigo-50 transition-all flex items-center gap-2 whitespace-nowrap active:scale-95"
                                                >
                                                    <FileText size={14} />
                                                    {t('patients_page.actions.view_medical_record')}
                                                </button>
                                                {/* TERTIARY: Request Follow-up */}
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        openRequestModal(patient);
                                                    }}
                                                    className="px-3 py-2 bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold rounded-xl hover:bg-amber-100 transition-all flex items-center gap-2 whitespace-nowrap active:scale-95"
                                                >
                                                    <CalendarPlus size={14} />
                                                    {t('patients_page.actions.request_followup') || 'Request Follow-up'}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="5" className="px-6 py-12 text-center text-slate-400">
                                        <User size={48} className="mx-auto mb-4 opacity-10" />
                                        <p className="text-lg font-medium">{t('patients_page.empty.no_patients_found')}</p>
                                        <p className="text-sm">{t('patients_page.empty.assigned_patients_hint')}</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* ─── APPOINTMENT REQUEST MODAL ─────────────────────────────── */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            {isRequestModalOpen && selectedPatient && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
                    <div className="bg-white w-full max-w-lg rounded-[3rem] shadow-2xl overflow-hidden border border-slate-100">
                        {/* Modal Header */}
                        <div className="p-8 pb-0 flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <div className="p-4 bg-amber-50 text-amber-600 rounded-2xl">
                                    <CalendarPlus size={28} />
                                </div>
                                <div>
                                    <h3 className="text-2xl font-black text-slate-900 tracking-tight">Request Appointment</h3>
                                    <p className="text-slate-500 font-medium text-sm">Your assistant will schedule this</p>
                                </div>
                            </div>
                            <button
                                onClick={() => { setIsRequestModalOpen(false); setSelectedPatient(null); }}
                                className="p-3 text-slate-400 hover:text-slate-900 hover:bg-slate-50 rounded-2xl transition-all"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <div className="p-8 space-y-6">
                            {/* Patient Context */}
                            <div className="bg-slate-50 rounded-[2rem] p-5 border border-slate-100 flex items-center gap-4">
                                <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center font-black text-lg border border-indigo-100">
                                    {selectedPatient.name?.charAt(0) || 'P'}
                                </div>
                                <div>
                                    <p className="font-black text-slate-900">{selectedPatient.name}</p>
                                    <p className="text-xs text-slate-500 font-medium">{selectedPatient.email}</p>
                                </div>
                            </div>

                            {/* Reason */}
                            <div className="space-y-2">
                                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">
                                    Reason / Clinical Notes *
                                </label>
                                <textarea
                                    className="input-premium min-h-[100px]"
                                    placeholder="Follow-up needed for blood work results, post-operative check, medication review..."
                                    value={requestForm.notes}
                                    onChange={(e) => setRequestForm({ ...requestForm, notes: e.target.value })}
                                    autoFocus
                                />
                            </div>

                            {/* Priority + Timeframe Row */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Priority</label>
                                    <select
                                        className="input-premium py-3 appearance-none bg-white"
                                        value={requestForm.priority}
                                        onChange={(e) => setRequestForm({ ...requestForm, priority: e.target.value })}
                                    >
                                        <option value="LOW">Low</option>
                                        <option value="NORMAL">Normal</option>
                                        <option value="URGENT">Urgent</option>
                                        <option value="CRITICAL">Critical</option>
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1">Timeframe</label>
                                    <select
                                        className="input-premium py-3 appearance-none bg-white"
                                        value={requestForm.timeframe}
                                        onChange={(e) => setRequestForm({ ...requestForm, timeframe: e.target.value })}
                                    >
                                        <option value="ASAP">ASAP</option>
                                        <option value="3_DAYS">Within 3 Days</option>
                                        <option value="1_WEEK">Within 1 Week</option>
                                        <option value="2_WEEKS">Within 2 Weeks</option>
                                        <option value="1_MONTH">Within 1 Month</option>
                                    </select>
                                </div>
                            </div>

                            {/* Preferred Date (Optional) */}
                            <div className="space-y-2">
                                <label className="text-xs font-black text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-2">
                                    <Clock size={12} />
                                    Preferred Date (Optional)
                                </label>
                                <input
                                    type="datetime-local"
                                    className="input-premium py-3"
                                    value={requestForm.suggestedDate}
                                    onChange={(e) => setRequestForm({ ...requestForm, suggestedDate: e.target.value })}
                                />
                            </div>

                            {/* Info Notice */}
                            <div className="flex items-start gap-3 p-4 bg-blue-50 border border-blue-100 rounded-2xl">
                                <AlertCircle size={16} className="text-blue-500 flex-shrink-0 mt-0.5" />
                                <p className="text-xs text-blue-700 font-medium">
                                    This request will be sent to your department assistant who will finalize the schedule and notify the patient.
                                </p>
                            </div>

                            {/* Actions */}
                            <div className="flex gap-4 pt-2 border-t border-slate-100">
                                <button
                                    onClick={() => { setIsRequestModalOpen(false); setSelectedPatient(null); }}
                                    disabled={submitting}
                                    className="flex-1 py-4 rounded-[1.5rem] bg-white border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-all active:scale-95"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={handleSubmitRequest}
                                    disabled={submitting || !requestForm.notes.trim()}
                                    className="flex-1 py-4 rounded-[1.5rem] bg-indigo-600 text-white font-black shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50"
                                >
                                    {submitting ? (
                                        <><Loader2 className="animate-spin" size={18} /> Sending...</>
                                    ) : (
                                        <><CheckCircle size={18} /> Send Request</>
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

export default DoctorPatients;
