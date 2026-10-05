import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  requiredTypedText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  requiredTypedText,
  onConfirm,
  onCancel,
  danger = false,
}) => {
  const [inputVal, setInputVal] = useState('');

  if (!isOpen) return null;

  const isMatched = !requiredTypedText || inputVal.trim() === requiredTypedText;

  const handleConfirm = () => {
    if (isMatched) {
      onConfirm();
      setInputVal('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl w-full max-w-md p-6 border border-slate-200/90 shadow-2xl relative animate-slideUp">
        <button
          onClick={onCancel}
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-4">
          <div
            className={`p-3 rounded-xl flex-shrink-0 border ${
              danger
                ? 'bg-rose-50 text-rose-600 border-rose-200/80'
                : 'bg-brand-50 text-brand-600 border-brand-200/80'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">{title}</h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">{message}</p>
          </div>
        </div>

        {requiredTypedText && (
          <div className="mt-5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Type <span className="font-mono text-brand-600 font-bold px-1 py-0.5 bg-brand-50 border border-brand-200 rounded">{requiredTypedText}</span> to confirm:
            </label>
            <input
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder={requiredTypedText}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
            />
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            onClick={onCancel}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200/80 text-slate-700 rounded-xl text-xs sm:text-sm font-semibold transition-colors border border-slate-200"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!isMatched}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              !isMatched
                ? 'opacity-40 cursor-not-allowed bg-slate-200 text-slate-400'
                : danger
                ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-xs hover:shadow-sm'
                : 'bg-brand-600 hover:bg-brand-500 text-white shadow-xs hover:shadow-sm'
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};
