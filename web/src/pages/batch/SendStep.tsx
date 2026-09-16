import React, { useState, useEffect } from 'react';
import { sendApi } from '../../api';
import { StatusBadge } from '../../components/StatusBadge';
import { Play, Pause, RefreshCw, ArrowRight, CheckCircle, AlertTriangle } from 'lucide-react';

interface SendStepProps {
  batch: any;
  onUpdate: () => void;
  onNext: () => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const SendStep: React.FC<SendStepProps> = ({ batch, onUpdate, onNext, showToast }) => {
  const [summary, setSummary] = useState<any>({
    total: 0,
    sent: 0,
    failed: 0,
    pending: 0,
    sending: 0,
    skipped: 0,
    isPaused: false,
  });
  const [logs, setLogs] = useState<any[]>([]);
  const [isSendingActive, setIsSendingActive] = useState(false);

  useEffect(() => {
    // Automatically trigger batch send on step load if not already started
    sendApi.sendAll(batch.id).catch(() => {});
  }, [batch.id]);

  useEffect(() => {
    let sse: EventSource | null = null;

    try {
      sse = new EventSource(`/api/batches/${batch.id}/send/progress`, { withCredentials: true });
      sse.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          setSummary(data);
        } catch {}
      };
    } catch {}

    const interval = setInterval(() => {
      sendApi.getSummary(batch.id).then(setSummary).catch(() => {});
      sendApi.getLogs(batch.id).then(setLogs).catch(() => {});
    }, 2500);

    return () => {
      if (sse) sse.close();
      clearInterval(interval);
    };
  }, [batch.id]);

  const handlePauseToggle = async () => {
    try {
      if (summary.isPaused) {
        await sendApi.resume(batch.id);
        showToast('info', 'Send resumed');
      } else {
        await sendApi.pause(batch.id);
        showToast('info', 'Send paused');
      }
    } catch (err: any) {
      showToast('error', 'Action failed', err.message);
    }
  };

  const handleRetryFailed = async () => {
    try {
      await sendApi.retryFailed(batch.id);
      showToast('info', 'Retrying failed emails');
    } catch (err: any) {
      showToast('error', 'Retry error', err.message);
    }
  };

  const isFinished = summary.total > 0 && summary.sent + summary.failed + summary.skipped >= summary.total;
  const progressPercent = summary.total > 0 ? Math.round(((summary.sent + summary.failed) / summary.total) * 100) : 0;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="glass-panel p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Step 9: Real-Time Batch Send Monitor</h2>
          <p className="text-sm text-slate-500">
            Live execution dashboard. Safe to close or refresh at any time—state is managed on server.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handlePauseToggle}
            className={`px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition-all ${
              summary.isPaused
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md'
                : 'bg-amber-600 hover:bg-amber-500 text-white shadow-md'
            }`}
          >
            {summary.isPaused ? (
              <>
                <Play className="w-4 h-4" />
                <span>Resume Send</span>
              </>
            ) : (
              <>
                <Pause className="w-4 h-4" />
                <span>Pause Queue</span>
              </>
            )}
          </button>

          <button
            onClick={onNext}
            className="px-5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-sm font-semibold shadow-lg shadow-brand-600/20 flex items-center gap-2 transition-all"
          >
            <span>View Final Report</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Progress Cards Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="glass-panel p-4 text-center border-l-4 border-l-emerald-500">
          <div className="text-xs font-semibold text-slate-500 uppercase">Sent</div>
          <div className="text-2xl font-black text-emerald-600 mt-1">{summary.sent}</div>
        </div>
        <div className="glass-panel p-4 text-center border-l-4 border-l-sky-500">
          <div className="text-xs font-semibold text-slate-500 uppercase">In Flight</div>
          <div className="text-2xl font-black text-sky-600 mt-1">{summary.sending}</div>
        </div>
        <div className="glass-panel p-4 text-center border-l-4 border-l-slate-400">
          <div className="text-xs font-semibold text-slate-500 uppercase">Pending</div>
          <div className="text-2xl font-black text-slate-800 mt-1">{summary.pending}</div>
        </div>
        <div className="glass-panel p-4 text-center border-l-4 border-l-rose-500">
          <div className="text-xs font-semibold text-slate-500 uppercase">Failed</div>
          <div className="text-2xl font-black text-rose-600 mt-1">{summary.failed}</div>
        </div>
      </div>

      {/* Progress Bar & Actions */}
      <div className="glass-panel p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RefreshCw className={`w-5 h-5 text-brand-600 ${!isFinished && !summary.isPaused ? 'animate-spin' : ''}`} />
            <span className="text-sm font-bold text-slate-900">
              {isFinished ? 'Batch Send Completed' : summary.isPaused ? 'Batch Queue Paused' : 'Sending in Progress...'}
            </span>
          </div>
          <span className="text-xs font-mono font-bold text-brand-600">{progressPercent}%</span>
        </div>

        <div className="w-full bg-slate-100 h-3.5 rounded-full overflow-hidden border border-slate-200">
          <div
            className="bg-gradient-to-r from-brand-600 to-emerald-500 h-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {summary.failed > 0 && (
          <div className="flex justify-end">
            <button
              onClick={handleRetryFailed}
              className="px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Retry {summary.failed} Failed Emails
            </button>
          </div>
        )}
      </div>

      {/* Live Activity Log Stream */}
      <div className="glass-panel p-6 space-y-3">
        <h3 className="text-base font-bold text-slate-900">Live Execution Log Stream</h3>
        <div className="bg-slate-900 rounded-xl border border-slate-800 p-4 max-h-80 overflow-y-auto font-mono text-xs space-y-1.5 text-slate-200 shadow-inner">
          {logs.length === 0 ? (
            <div className="text-slate-500 italic">Waiting for send logs...</div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="flex items-start gap-2">
                <span className="text-slate-500">{new Date(log.created_at).toLocaleTimeString()}</span>
                <span
                  className={`font-semibold ${
                    log.level === 'ERROR' ? 'text-rose-400' : log.level === 'WARN' ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  [{log.action}]
                </span>
                <span className="text-slate-300">{log.message}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
