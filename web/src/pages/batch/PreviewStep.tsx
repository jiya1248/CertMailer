import React, { useState, useEffect } from 'react';
import { recipientsApi } from '../../api';
import { Eye, ArrowRight, RefreshCw, FileText } from 'lucide-react';

interface PreviewStepProps {
  batch: any;
  onNext: () => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const PreviewStep: React.FC<PreviewStepProps> = ({ batch, onNext, showToast }) => {
  const [recipients, setRecipients] = useState<any[]>([]);
  const [selectedRecipient, setSelectedRecipient] = useState<any | null>(null);
  const [previewPngUrl, setPreviewPngUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  useEffect(() => {
    const loadRecipients = async () => {
      try {
        const list = await recipientsApi.list(batch.id);
        setRecipients(list);
        if (list.length > 0) {
          setSelectedRecipient(list[0]);
        }
      } catch (err) {
        console.error(err);
      }
    };
    loadRecipients();
  }, [batch.id]);

  useEffect(() => {
    if (!selectedRecipient) return;

    let isMounted = true;
    setLoadingPreview(true);

    fetch(`/api/batches/${batch.id}/preview.png`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sampleName: selectedRecipient.name }),
    })
      .then((res) => res.blob())
      .then((blob) => {
        if (isMounted) {
          const url = URL.createObjectURL(blob);
          setPreviewPngUrl(url);
        }
      })
      .catch((err) => {
        if (isMounted) showToast('error', 'Preview render error', err.message);
      })
      .finally(() => {
        if (isMounted) setLoadingPreview(false);
      });

    return () => {
      isMounted = false;
    };
  }, [batch.id, selectedRecipient]);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="glass-panel p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Step 4: Sample Certificate Preview</h2>
          <p className="text-sm text-slate-500">
            Select any recipient from your list to verify how their name renders on the certificate.
          </p>
        </div>
        <button
          onClick={onNext}
          className="px-5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-sm font-semibold shadow-lg shadow-brand-600/20 flex items-center gap-2 transition-all"
        >
          <span>Confirm & Proceed to Batch Generation</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Recipient Picker Sidebar */}
        <div className="glass-panel p-4 space-y-3 max-h-[600px] flex flex-col">
          <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-2">
            Select Recipient ({recipients.length})
          </h3>
          <div className="overflow-y-auto flex-1 space-y-1 pr-1">
            {recipients.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelectedRecipient(r)}
                className={`w-full text-left p-3 rounded-xl border text-xs transition-all ${
                  selectedRecipient?.id === r.id
                    ? 'bg-brand-50 border-brand-500 text-brand-900 shadow-sm ring-1 ring-brand-500'
                    : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="font-semibold text-slate-900 text-sm truncate">{r.name}</div>
                <div className="font-mono text-slate-500 truncate mt-0.5">{r.email}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Certificate Render Viewer */}
        <div className="md:col-span-2 glass-panel p-6 flex flex-col items-center justify-center min-h-[450px]">
          {loadingPreview ? (
            <div className="flex flex-col items-center gap-3 text-slate-500 py-12">
              <RefreshCw className="w-8 h-8 animate-spin text-brand-600" />
              <span className="text-sm font-medium">Rendering PDF Certificate Preview...</span>
            </div>
          ) : previewPngUrl ? (
            <div className="w-full space-y-4 text-center">
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-md bg-white max-w-2xl mx-auto">
                <img src={previewPngUrl} alt="Certificate Sample Preview" className="w-full h-auto block" />
              </div>
              <p className="text-xs text-slate-500">
                Rendering live sample for <strong className="text-slate-900">{selectedRecipient?.name}</strong>
              </p>
            </div>
          ) : (
            <div className="text-center text-slate-400 py-12">
              <FileText className="w-12 h-12 mx-auto mb-2 opacity-40" />
              <p>Select a recipient to view rendering preview</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
