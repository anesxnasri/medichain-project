import React, { useState } from 'react';
import { Calendar, Clock, X, User, CheckCircle, AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * ScheduleModal
 * 
 * Provides a premium clinical interface for assistants to finalize
 * appointment dates with patients.
 * 
 * Props:
 * @param {boolean} isOpen - Modal visibility state
 * @param {Function} onClose - Handler to close the modal
 * @param {Function} onConfirm - Handler to submit the (appointmentId, selectedDate)
 * @param {Object} appointment - The appointment data context
 */
const ScheduleModal = ({ isOpen, onClose, onConfirm, appointment }) => {
    const { t } = useTranslation();
    const [selectedDate, setSelectedDate] = useState('');
    const [error, setError] = useState('');

    if (!isOpen) return null;

    const handleConfirm = () => {
        if (!selectedDate) {
            setError(t('shared_ui.modals.schedule.select_valid_datetime'));
            return;
        }

        const now = new Date();
        if (new Date(selectedDate) < now) {
            setError(t('shared_ui.modals.schedule.date_in_past'));
            return;
        }

        setError('');
        onConfirm(appointment.id, selectedDate);
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-white w-full max-w-lg rounded-[3rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 border border-slate-100">
                {/* Header */}
                <div className="p-8 pb-0 relative">
                    <div className="flex items-center gap-4">
                        <div className="p-4 bg-indigo-50 text-indigo-600 rounded-2xl">
                            <Calendar size={28} />
                        </div>
                        <div>
                            <h3 className="text-2xl font-black text-slate-900 tracking-tight">{t('shared_ui.modals.schedule.title')}</h3>
                            <p className="text-slate-500 font-medium text-sm">{t('shared_ui.modals.schedule.subtitle')}</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="absolute end-8 top-8 p-3 text-slate-400 hover:text-slate-900 hover:bg-slate-50 rounded-2xl transition-all"
                        aria-label={t('shared_ui.modals.actions.close')}
                    >
                        <X size={24} />
                    </button>
                </div>

                <div className="p-8 space-y-8">
                    {/* Patient / Context Info */}
                    <div className="bg-slate-50 rounded-[2rem] p-6 border border-slate-100">
                        <div className="grid grid-cols-2 gap-6">
                            <div className="space-y-1">
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('shared_ui.modals.schedule.patient')}</p>
                                <div className="flex items-center gap-2">
                                    <User size={14} className="text-indigo-500" />
                                    <p className="font-bold text-slate-800">{appointment?.patient?.name || t('shared_ui.common.to_be_determined')}</p>
                                </div>
                            </div>
                            <div className="space-y-1">
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('shared_ui.modals.schedule.request_type')}</p>
                                <div className="flex items-center gap-2">
                                    <CheckCircle size={14} className="text-emerald-500" />
                                    <p className="font-bold text-slate-800">{t('shared_ui.modals.schedule.follow_up_session')}</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Date Input */}
                    <div className="space-y-4">
                        <label className="text-sm font-black text-slate-900 ms-1 flex items-center gap-2">
                            <Clock size={16} className="text-indigo-600" />
                            {t('shared_ui.modals.schedule.select_datetime')}
                        </label>
                        <div className="relative group">
                            <input
                                type="datetime-local"
                                value={selectedDate}
                                onChange={(e) => {
                                    setSelectedDate(e.target.value);
                                    if (error) setError('');
                                }}
                                className={`w-full p-5 bg-slate-50 border-2 rounded-[1.5rem] font-bold text-slate-800 transition-all outline-none focus:bg-white focus:ring-4 focus:ring-indigo-500/10 ${error ? 'border-red-200 focus:border-red-500' : 'border-slate-100 focus:border-indigo-600'
                                    }`}
                            />
                        </div>
                        {error && (
                            <div className="flex items-center gap-2 text-red-500 text-xs font-bold animate-in slide-in-from-top-1 ml-1">
                                <AlertCircle size={14} />
                                {error}
                            </div>
                        )}
                    </div>

                    {/* Actions */}
                    <div className="flex gap-4 pt-4 border-t border-slate-100">
                        <button
                            onClick={onClose}
                            className="flex-1 py-5 rounded-[1.5rem] bg-white border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-all active:scale-95"
                        >
                            {t('shared_ui.modals.actions.cancel')}
                        </button>
                        <button
                            onClick={handleConfirm}
                            className="flex-1 py-5 rounded-[1.5rem] bg-indigo-600 text-white font-black shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all active:scale-95 flex items-center justify-center gap-2"
                        >
                            {t('shared_ui.modals.actions.confirm')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ScheduleModal;
