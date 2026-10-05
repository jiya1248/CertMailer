import React, { useState, useEffect } from 'react';
import { recipientsApi } from '../../api';
import { Eye, ArrowRight, RefreshCw, FileText, Search, User } from 'lucide-react';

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
  const [searchQuery, setSearchQuery] = useState('');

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

  const filteredRecipients = recipients.filter(
    (r) =>
      r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn">
      {/* Step Header */}
      <div className="clean-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-brand-50 text-brand-700 border border-brand-200">
              Step 4 of 10
            </span>
            <span className="text-xs font-semibold text-slate-400">Visual Quality Check</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Sample Certificate Preview</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Select any recipient from your list to verify how their name renders on the certificate.
          </p>
        </div>
        <button
          onClick={onNext}
          className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs hover:shadow-sm flex items-center justify-center gap-2 transition-all self-start md:self-auto"
        >
          <span>Proceed to Generation</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Recipient Picker Sidebar */}
        <div className="clean-card p-4 space-y-3 max-h-[600px] flex flex-col">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Recipients ({recipients.length})
            </h3>
            <span className="text-[11px] text-slate-400">Click to preview</span>
          </div>

          {/* Quick Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Filter names..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-brand-500 focus:bg-white"
            />
          </div>

          <div className="overflow-y-auto flex-1 space-y-1.5 pr-1">
            {filteredRecipients.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelectedRecipient(r)}
                className={`w-full text-left p-2.5 rounded-xl border text-xs transition-all ${
                  selectedRecipient?.id === r.id
                    ? 'bg-brand-50 border-brand-500/80 text-brand-900 shadow-2xs ring-1 ring-brand-500/20'
                    : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="font-semibold text-slate-900 text-xs sm:text-sm truncate flex items-center gap-1.5">
                  <User className="w-3 h-3 text-slate-400 flex-shrink-0" />
                  <span className="truncate">{r.name}</span>
                </div>
                <div className="font-mono text-slate-400 truncate mt-0.5 text-[11px] pl-4.5">
                  {r.email}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Certificate Render Viewer */}
        <div className="md:col-span-2 clean-card p-5 sm:p-6 flex flex-col items-center justify-center min-h-[460px]">
          {loadingPreview ? (
            <div className="flex flex-col items-center gap-3 text-slate-500 py-16">
              <RefreshCw className="w-8 h-8 animate-spin text-brand-600" />
              <span className="text-xs sm:text-sm font-medium">Rendering PDF Certificate Sample...</span>
            </div>
          ) : previewPngUrl ? (
            <div className="w-full space-y-4 text-center">
              <div className="border border-slate-200/90 rounded-2xl overflow-hidden shadow-md bg-white max-w-2xl mx-auto">
                <img src={previewPngUrl} alt="Certificate Sample Preview" className="w-full h-auto block" />
              </div>
              <p className="text-xs text-slate-500">
                Live certificate sample for <strong className="text-slate-900">{selectedRecipient?.name}</strong>
              </p>
            </div>
          ) : (
            <div className="text-center text-slate-400 py-16 space-y-2">
              <FileText className="w-10 h-10 mx-auto opacity-40" />
              <p className="text-xs sm:text-sm">Select a recipient from the list to preview their personalized certificate</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
