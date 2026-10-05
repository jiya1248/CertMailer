import React, { useState, useEffect } from 'react';
import { sendApi } from '../../api';
import { StatusBadge } from '../../components/StatusBadge';
import { Play, Pause, RefreshCw, ArrowRight, CheckCircle2, AlertTriangle, Radio, Terminal } from 'lucide-react';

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
    <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn">
      {/* Step Header */}
      <div className="clean-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-brand-50 text-brand-700 border border-brand-200">
              Step 9 of 10
            </span>
            <span className="text-xs font-semibold text-slate-400">Live Delivery Engine</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <span>Real-Time Batch Send Monitor</span>
            {!isFinished && !summary.isPaused && (
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
            )}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Live execution dashboard. Safe to close or refresh at any time—state is managed autonomously on the server.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handlePauseToggle}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-all shadow-xs ${
              summary.isPaused
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-amber-600 hover:bg-amber-500 text-white'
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
            className="px-5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs hover:shadow-sm flex items-center gap-2 transition-all"
          >
            <span>View Final Report</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Progress Cards Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Sent</span>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-emerald-600 tracking-tight">{summary.sent}</div>
          <span className="text-[11px] text-slate-400 mt-0.5">Delivered to recipient</span>
        </div>

        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">In Flight</span>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-sky-600 tracking-tight">{summary.sending}</div>
          <span className="text-[11px] text-slate-400 mt-0.5">Currently dispatching</span>
        </div>

        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pending</span>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">{summary.pending}</div>
          <span className="text-[11px] text-slate-400 mt-0.5">Waiting in queue</span>
        </div>

        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Failed</span>
          <div className="mt-2 text-2xl sm:text-3xl font-extrabold text-rose-600 tracking-tight">{summary.failed}</div>
          <span className="text-[11px] text-slate-400 mt-0.5">Errors encountered</span>
        </div>
      </div>

      {/* Progress Bar & Actions */}
      <div className="clean-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <RefreshCw className={`w-4 h-4 text-brand-600 ${!isFinished && !summary.isPaused ? 'animate-spin' : ''}`} />
            <span className="text-sm font-bold text-slate-900">
              {isFinished ? 'Batch Send Completed' : summary.isPaused ? 'Batch Queue Paused' : 'Sending in Progress...'}
            </span>
          </div>
          <span className="text-xs font-mono font-bold text-brand-600">{progressPercent}%</span>
        </div>

        <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden border border-slate-200/60">
          <div
            className="bg-brand-600 h-full transition-all duration-300 rounded-full"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {summary.failed > 0 && (
          <div className="flex justify-end pt-1">
            <button
              onClick={handleRetryFailed}
              className="px-3.5 py-1.5 bg-amber-50 hover:bg-amber-100/80 text-amber-800 border border-amber-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Retry {summary.failed} Failed Emails</span>
            </button>
          </div>
        )}
      </div>

      {/* Live Activity Log Stream */}
      <div className="clean-card p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-slate-700" />
          <h3 className="text-sm sm:text-base font-bold text-slate-900">Live Execution Log Stream</h3>
        </div>

        <div className="bg-slate-900 rounded-2xl border border-slate-800 p-4 max-h-80 overflow-y-auto font-mono text-xs space-y-2 text-slate-200 shadow-inner">
          {logs.length === 0 ? (
            <div className="text-slate-500 italic">Waiting for send logs...</div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="flex items-start gap-2 leading-relaxed">
                <span className="text-slate-500 flex-shrink-0">
                  {new Date(log.created_at).toLocaleTimeString()}
                </span>
                <span
                  className={`font-semibold flex-shrink-0 ${
                    log.level === 'ERROR' ? 'text-rose-400' : log.level === 'WARN' ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  [{log.action}]
                </span>
                <span className="text-slate-300 break-all">{log.message}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
