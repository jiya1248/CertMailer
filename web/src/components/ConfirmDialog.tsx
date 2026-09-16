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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl w-full max-w-md p-6 border border-slate-200 shadow-2xl relative">
        <button
          onClick={onCancel}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-start gap-4">
          <div className={`p-3 rounded-xl flex-shrink-0 ${danger ? 'bg-rose-50 text-rose-600 border border-rose-200' : 'bg-brand-50 text-brand-600 border border-brand-200'}`}>
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            <p className="text-sm text-slate-600 mt-1">{message}</p>
          </div>
        </div>

        {requiredTypedText && (
          <div className="mt-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Type <span className="font-mono text-brand-600 font-bold">{requiredTypedText}</span> to confirm:
            </label>
            <input
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder={requiredTypedText}
              className="w-full bg-white border border-slate-300 rounded-md px-3 py-1.5 text-sm font-mono text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            onClick={onCancel}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-medium transition-colors border border-slate-200"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!isMatched}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
              !isMatched
                ? 'opacity-40 cursor-not-allowed bg-slate-200 text-slate-400'
                : danger
                ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/30'
                : 'bg-brand-600 hover:bg-brand-500 text-white shadow-lg shadow-brand-600/30'
            }`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};
