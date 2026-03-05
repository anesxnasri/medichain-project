import { useState, useEffect } from 'react';
import { AlertTriangle, AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const EmergencyAccessModal = ({ isOpen, onClose, onConfirm, isLoading }) => {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setReason('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (!reason.trim()) {
      return;
    }
    onConfirm(reason);
  };

  const handleClose = () => {
    if (isLoading) return;
    setReason('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-[2.5rem] shadow-2xl max-w-lg w-full overflow-hidden animate-slide-up border border-red-100">
        <div className="bg-red-600 p-8 text-white relative text-start">
          <button
            type="button"
            onClick={handleClose}
            disabled={isLoading}
            className="absolute end-4 top-4 p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-all disabled:opacity-50"
            aria-label={t('shared_ui.emergency_access.close')}
          >
            <X size={20} />
          </button>

          <div className="absolute top-0 end-0 p-4 opacity-20 pointer-events-none">
            <AlertTriangle size={80} />
          </div>
          <h3 className="text-2xl font-black mb-2 flex items-center gap-3">
            <AlertTriangle size={28} />
            {t('shared_ui.emergency_access.title')}
          </h3>
          <p className="text-red-100 font-medium text-sm">
            {t('shared_ui.emergency_access.warning')}
          </p>
        </div>

        <div className="p-8 space-y-6 text-start">
          <div className="space-y-3">
            <label className="text-xs font-black text-slate-400 uppercase tracking-widest ms-1">
              {t('shared_ui.emergency_access.reason_label')}
            </label>
            <textarea
              className="input-premium min-h-[120px] focus:ring-red-100 border-red-50"
              placeholder={t('shared_ui.emergency_access.reason_placeholder')}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              autoFocus
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row rtl:sm:flex-row-reverse gap-3">
            <button
              type="button"
              onClick={handleClose}
              disabled={isLoading}
              className="w-full py-4 bg-slate-50 text-slate-500 rounded-2xl font-bold hover:bg-slate-100 transition-all disabled:opacity-50"
            >
              {t('shared_ui.emergency_access.cancel')}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={isLoading || !reason.trim()}
              className="w-full py-4 bg-red-600 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-red-700 transition-all shadow-xl shadow-red-200 flex items-center justify-center gap-3 disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="animate-spin" size={20} />
                  {t('shared_ui.emergency_access.loading')}
                </>
              ) : (
                <>
                  <CheckCircle2 size={20} />
                  {t('shared_ui.emergency_access.confirm')}
                </>
              )}
            </button>
          </div>

          <div className="bg-amber-50 rounded-2xl p-4 border border-amber-100 flex gap-3 italic">
            <AlertCircle size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <p className="text-[10px] text-amber-700 font-medium leading-relaxed">
              {t('shared_ui.emergency_access.notice')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmergencyAccessModal;