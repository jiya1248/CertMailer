import React, { useState, useEffect } from 'react';
import { certificatesApi, recipientsApi } from '../../api';
import { StatusBadge } from '../../components/StatusBadge';
import { Play, Download, RefreshCw, ArrowRight, CheckCircle2, AlertTriangle } from 'lucide-react';

interface GenerateStepProps {
  batch: any;
  onUpdate: () => void;
  onNext: () => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const GenerateStep: React.FC<GenerateStepProps> = ({ batch, onUpdate, onNext, showToast }) => {
  const [recipients, setRecipients] = useState<any[]>([]);
  const [generating, setGenerating] = useState(false);
  const [statusSummary, setStatusSummary] = useState<any>({ total: 0, generated: 0, pending: 0, failed: 0 });

  const loadData = async () => {
    try {
      const [list, summary] = await Promise.all([
        recipientsApi.list(batch.id),
        certificatesApi.getStatus(batch.id),
      ]);
      setRecipients(list);
      setStatusSummary(summary);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 3000);
    return () => clearInterval(interval);
  }, [batch.id]);

  const handleStartGeneration = async () => {
    setGenerating(true);
    try {
      await certificatesApi.generate(batch.id);
      showToast('info', 'Generation started', 'Certificates are being generated in the background.');
      loadData();
    } catch (err: any) {
      showToast('error', 'Generation error', err.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleRetryFailed = async () => {
    try {
      await certificatesApi.retryFailed(batch.id);
      showToast('info', 'Retrying failed certificates');
      loadData();
    } catch (err: any) {
      showToast('error', 'Retry error', err.message);
    }
  };

  const isAllGenerated = statusSummary.total > 0 && statusSummary.generated === statusSummary.total;
  const progressPercent = statusSummary.total > 0 ? Math.round((statusSummary.generated / statusSummary.total) * 100) : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="glass-panel p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Step 5: Generate PDF Certificates</h2>
          <p className="text-sm text-slate-500">
            Generate one personalized, high-resolution PDF certificate per recipient.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {statusSummary.generated > 0 && (
            <a
              href={`/api/batches/${batch.id}/certificates/zip`}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Download ZIP</span>
            </a>
          )}
          <button
            onClick={onNext}
            disabled={statusSummary.generated === 0}
            className="px-5 py-2 bg-brand-600 hover:bg-brand-500 disabled:opacity-40 text-white rounded-lg text-sm font-semibold shadow-lg shadow-brand-600/20 flex items-center gap-2 transition-all"
          >
            <span>Next: Compose Email</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Progress Card */}
      <div className="glass-panel p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-brand-50 border border-brand-200 text-brand-600 flex items-center justify-center">
              <RefreshCw className={`w-6 h-6 ${progressPercent > 0 && progressPercent < 100 ? 'animate-spin' : ''}`} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {isAllGenerated
                  ? 'All Certificates Generated'
                  : `${statusSummary.generated} of ${statusSummary.total} Certificates Generated`}
              </h3>
              <p className="text-xs text-slate-500">
                {statusSummary.pending} pending &bull; {statusSummary.failed} failed
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {statusSummary.failed > 0 && (
              <button
                onClick={handleRetryFailed}
                className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Retry {statusSummary.failed} Failed
              </button>
            )}

            {!isAllGenerated && (
              <button
                onClick={handleStartGeneration}
                disabled={generating}
                className="px-4 py-2 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white rounded-lg text-sm font-semibold shadow-lg flex items-center gap-2 transition-all"
              >
                <Play className="w-4 h-4" />
                <span>{generating ? 'Queuing...' : 'Generate All Certificates'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden border border-slate-200">
          <div
            className="bg-gradient-to-r from-brand-600 to-emerald-500 h-full transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Recipient Certificate Status List */}
      <div className="glass-panel p-6 space-y-4">
        <h3 className="text-base font-bold text-slate-900">Recipient Certificates</h3>
        <div className="overflow-x-auto max-h-96 rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm text-slate-700">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase border-b border-slate-200 sticky top-0">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Recipient Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Cert Status</th>
                <th className="px-4 py-3">Generated File</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {recipients.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{r.row_index}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{r.name}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{r.email}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.cert_status} />
                  </td>
                  <td className="px-4 py-3">
                    {r.cert_status === 'GENERATED' ? (
                      <a
                        href={`/api/recipients/${r.id}/certificate`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-mono text-brand-600 hover:text-brand-700 hover:underline font-medium"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {r.cert_filename || 'view.pdf'}
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400">&mdash;</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
