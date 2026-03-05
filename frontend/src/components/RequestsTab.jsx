import React, { useState, useEffect } from 'react';
import { useWeb3 } from '../contexts/Web3Context';
import api from '../utils/api';
import { useTranslation } from 'react-i18next';
import { 
    Users, 
    CheckCircle, 
    XCircle, 
    ArrowRight, 
    Mail, 
    Wallet, 
    Calendar,
    Stethoscope,
    ShieldCheck,
    Clock,
    AlertCircle
} from 'lucide-react';

const RequestsTab = () => {
    const { t } = useTranslation();
    const { account } = useWeb3();
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalOpen, setModalOpen] = useState(false);
    const [selectedRequest, setSelectedRequest] = useState(null);
    const [approvalData, setApprovalData] = useState({
        role: 'DOCTOR',
        name: '',
        specialization: '',
        licenseNumber: '',
        departmentId: '1'
    });
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        fetchRequests();
    }, []);

    const fetchRequests = async () => {
        setLoading(true);
        try {
            const res = await api.get('/hospitals/requests');
            setRequests(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            console.error('Failed to fetch requests:', err);
            setRequests([]);
        } finally {
            setLoading(false);
        }
    };

    const handleOpenModal = (request) => {
        setSelectedRequest(request);
        setApprovalData({
            role: 'DOCTOR',
            name: request.name || '',
            specialization: '',
            licenseNumber: '',
            departmentId: '1'
        });
        setModalOpen(true);
    };

    const handleApprove = async () => {
        setSubmitting(true);
        try {
            await api.post('/hospitals/approve-request', {
                userId: selectedRequest.id,
                role: approvalData.role,
                details: approvalData
            });

            setModalOpen(false);
            setSelectedRequest(null);
            fetchRequests(); // Re-fetch from DB
        } catch (err) {
            console.error('Approval failed:', err);
            alert(`Approval failed: ${err.response?.data?.message || err.message}`);
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center p-20 text-slate-400">
                <Clock className="w-10 h-10 animate-spin mb-4" />
                <p>{t('shared_ui.loading.pending_requests')}</p>
            </div>
        );
    }

    return (
        <div className="fade-in">
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                        <Users className="text-indigo-600" />
                        {t('shared_ui.modals.access.registration_requests')}
                    </h2>
                    <p className="text-slate-500 text-sm">{t('shared_ui.modals.access.registration_subtitle')}</p>
                </div>
                <div className="badge-premium bg-amber-50 text-amber-700 border-amber-100 uppercase tracking-tighter text-[10px] font-black">
                    {t('shared_ui.modals.access.pending_count', { count: requests.length })}
                </div>
            </div>

            {requests.length === 0 ? (
                <div className="card-premium flex flex-col items-center justify-center p-16 text-center">
                    <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4">
                        <ShieldCheck className="text-slate-200" size={32} />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mb-1">{t('shared_ui.modals.access.no_pending')}</h3>
                    <p className="text-slate-500 max-w-xs mx-auto">{t('shared_ui.modals.access.no_pending_hint')}</p>
                </div>
            ) : (
                <div className="grid gap-4">
                    {requests.map((request) => (
                        <div key={request.id} className="card-premium hover:border-indigo-100 transition-all p-5 flex items-center justify-between group">
                            <div className="flex items-center gap-5">
                                <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-600 font-black text-xl">
                                    {request.email[0].toUpperCase()}
                                </div>
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <h4 className="font-bold text-slate-900">{request.email}</h4>
                                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 font-bold uppercase tracking-wider">{t('shared_ui.modals.access.guest')}</span>
                                    </div>
                                    <div className="flex items-center gap-4 text-xs text-slate-400">
                                        <span className="flex items-center gap-1">
                                            <Wallet size={12} />
                                            {request.walletAddress.slice(0, 6)}...{request.walletAddress.slice(-4)}
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <Calendar size={12} />
                                            {new Date(request.createdAt).toLocaleDateString()}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <button 
                                onClick={() => handleOpenModal(request)}
                                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-lg shadow-indigo-100 transition-all flex items-center gap-2"
                            >
                                {t('shared_ui.modals.access.review_request')}
                                <ArrowRight size={16} />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* Approval Modal */}
            {modalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => !submitting && setModalOpen(false)}></div>
                    <div className="relative bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden fade-in-up">
                        <div className="p-8">
                            <h3 className="text-2xl font-black text-slate-900 mb-2">{t('shared_ui.modals.access.title')}</h3>
                            <p className="text-slate-500 mb-8 font-medium">{t('shared_ui.modals.access.assign_role_department')} <span className="text-indigo-600">{selectedRequest?.email}</span></p>
                            
                            <div className="space-y-6">
                                {/* Role Selection */}
                                <div className="grid grid-cols-2 gap-4">
                                    <button 
                                        onClick={() => setApprovalData({...approvalData, role: 'DOCTOR'})}
                                        className={`p-4 rounded-2xl border-2 flex flex-col items-center gap-2 transition-all ${approvalData.role === 'DOCTOR' ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-100 grayscale hover:grayscale-0'}`}
                                    >
                                        <Stethoscope className={approvalData.role === 'DOCTOR' ? 'text-indigo-600' : 'text-slate-400'} />
                                        <span className={`font-bold text-sm ${approvalData.role === 'DOCTOR' ? 'text-indigo-900' : 'text-slate-500'}`}>{t('shared_ui.modals.access.medical_doctor')}</span>
                                    </button>
                                    <button 
                                        onClick={() => setApprovalData({...approvalData, role: 'ASSISTANT'})}
                                        className={`p-4 rounded-2xl border-2 flex flex-col items-center gap-2 transition-all ${approvalData.role === 'ASSISTANT' ? 'border-indigo-600 bg-indigo-50/50' : 'border-slate-100 grayscale hover:grayscale-0'}`}
                                    >
                                        <Users className={approvalData.role === 'ASSISTANT' ? 'text-indigo-600' : 'text-slate-400'} />
                                        <span className={`font-bold text-sm ${approvalData.role === 'ASSISTANT' ? 'text-indigo-900' : 'text-slate-500'}`}>{t('shared_ui.modals.access.support_staff')}</span>
                                    </button>
                                </div>

                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-[10px] uppercase font-black text-slate-400 mb-1.5 ms-1">{t('shared_ui.modals.access.full_name')}</label>
                                        <input 
                                            type="text" 
                                            value={approvalData.name}
                                            onChange={(e) => setApprovalData({...approvalData, name: e.target.value})}
                                            className="w-full bg-slate-50 border-none rounded-xl p-3.5 text-sm font-bold placeholder:text-slate-300 ring-1 ring-slate-200 focus:ring-2 focus:ring-indigo-500"
                                            placeholder={t('shared_ui.modals.access.enter_full_name')}
                                        />
                                    </div>

                                    {approvalData.role === 'DOCTOR' ? (
                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-[10px] uppercase font-black text-slate-400 mb-1.5 ms-1">{t('shared_ui.modals.access.specialization')}</label>
                                                <input 
                                                    type="text" 
                                                    value={approvalData.specialization}
                                                    onChange={(e) => setApprovalData({...approvalData, specialization: e.target.value})}
                                                    className="w-full bg-slate-50 border-none rounded-xl p-3.5 text-sm font-bold placeholder:text-slate-300 ring-1 ring-slate-200 focus:ring-2 focus:ring-indigo-500"
                                                    placeholder={t('shared_ui.modals.access.specialization_example')}
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[10px] uppercase font-black text-slate-400 mb-1.5 ms-1">{t('shared_ui.modals.access.license_no')}</label>
                                                <input 
                                                    type="text" 
                                                    value={approvalData.licenseNumber}
                                                    onChange={(e) => setApprovalData({...approvalData, licenseNumber: e.target.value})}
                                                    className="w-full bg-slate-50 border-none rounded-xl p-3.5 text-sm font-bold placeholder:text-slate-300 ring-1 ring-slate-200 focus:ring-2 focus:ring-indigo-500"
                                                    placeholder={t('shared_ui.modals.access.required')}
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        <div>
                                            <label className="block text-[10px] uppercase font-black text-slate-400 mb-1.5 ms-1">{t('shared_ui.modals.access.department')}</label>
                                            <select 
                                                value={approvalData.departmentId}
                                                onChange={(e) => setApprovalData({...approvalData, departmentId: e.target.value})}
                                                className="w-full bg-slate-50 border-none rounded-xl p-3.5 text-sm font-bold ring-1 ring-slate-200 focus:ring-2 focus:ring-indigo-500"
                                            >
                                                <option value="1">{t('shared_ui.modals.access.departments.administrative')}</option>
                                                <option value="2">{t('shared_ui.modals.access.departments.radiology')}</option>
                                                <option value="3">{t('shared_ui.modals.access.departments.nursing')}</option>
                                                <option value="4">{t('shared_ui.modals.access.departments.emergency')}</option>
                                            </select>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="bg-slate-50 p-6 flex gap-3">
                            <button 
                                onClick={() => setModalOpen(false)}
                                disabled={submitting}
                                className="flex-1 py-3.5 font-bold text-slate-600 rounded-2xl hover:bg-slate-100 transition-all"
                            >
                                {t('shared_ui.modals.actions.cancel')}
                            </button>
                            <button 
                                onClick={handleApprove}
                                disabled={submitting || (approvalData.role === 'DOCTOR' && !approvalData.licenseNumber)}
                                className="flex-[2] py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl transition-all shadow-lg shadow-indigo-100 disabled:opacity-50 disabled:grayscale flex items-center justify-center gap-2"
                            >
                                {submitting ? <Clock className="animate-spin" size={18} /> : <ShieldCheck size={18} />}
                                {submitting ? t('shared_ui.loading.confirming') : t('shared_ui.modals.actions.confirm')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default RequestsTab;
