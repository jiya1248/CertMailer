import React from 'react';
import { Play, Pause, XOctagon, Download, CheckCircle, AlertCircle, RefreshCw, Send, Clock } from 'lucide-react';
import { CampaignProgress } from '../types';

interface CampaignMonitorProps {
  progress: CampaignProgress;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  onExportCsv: () => void;
}

export const CampaignMonitor: React.FC<CampaignMonitorProps> = ({
  progress,
  onPause,
  onResume,
  onCancel,
  onExportCsv,
}) => {
  const percent = progress.total > 0 ? Math.round(((progress.sent + progress.failed) / progress.total) * 100) : 0;
  const isRunning = progress.status === 'running';
  const isPaused = progress.status === 'paused';
  const isCompleted = progress.status === 'completed';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-6">
      {/* Header with Status Badge & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-900">Campaign Dispatch Center</h3>
            <span
              className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md ${
                isRunning
                  ? 'bg-blue-50 text-blue-700 border border-blue-200 animate-pulse'
                  : isPaused
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : isCompleted
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {progress.status}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isRunning && progress.currentRecipient ? (
              <span>Sending now: <strong className="text-slate-700">{progress.currentRecipient}</strong></span>
            ) : isCompleted ? (
              'All scheduled emails have been processed.'
            ) : (
              'Real-time automated delivery monitor.'
            )}
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {isRunning && (
            <button
              onClick={onPause}
              className="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold flex items-center gap-1.5 hover:bg-amber-100 transition-colors shadow-2xs"
            >
              <Pause className="w-3.5 h-3.5" /> Pause
            </button>
          )}

          {!isRunning && !isCompleted && progress.total > progress.sent && (
            <button
              onClick={onResume}
              className="px-3.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-semibold flex items-center gap-1.5 hover:bg-emerald-100 transition-colors shadow-2xs"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> Resume Dispatching ({Math.max(0, progress.total - progress.sent)} Pending)
            </button>
          )}

          {(isRunning || isPaused) && (
            <button
              onClick={onCancel}
              className="px-3 py-1.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 text-xs font-semibold flex items-center gap-1.5 hover:bg-rose-100 transition-colors shadow-2xs"
            >
              <XOctagon className="w-3.5 h-3.5" /> Stop
            </button>
          )}

          {progress.logs.length > 0 && (
            <button
              onClick={onExportCsv}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" /> Export CSV Report
            </button>
          )}
        </div>
      </div>

      {/* Progress Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/70">
          <span className="text-[11px] font-medium text-slate-500">Total Recipients</span>
          <p className="text-xl font-bold text-slate-900 mt-1">{progress.total}</p>
        </div>

        <div className="bg-emerald-50/60 rounded-xl p-3.5 border border-emerald-200/60">
          <span className="text-[11px] font-medium text-emerald-700 flex items-center gap-1">
            <CheckCircle className="w-3 h-3" /> Successfully Sent
          </span>
          <p className="text-xl font-bold text-emerald-800 mt-1">{progress.sent}</p>
        </div>

        <div className="bg-rose-50/60 rounded-xl p-3.5 border border-rose-200/60">
          <span className="text-[11px] font-medium text-rose-700 flex items-center gap-1">
            <AlertCircle className="w-3 h-3" /> Failed
          </span>
          <p className="text-xl font-bold text-rose-800 mt-1">{progress.failed}</p>
        </div>

        <div className="bg-blue-50/60 rounded-xl p-3.5 border border-blue-200/60">
          <span className="text-[11px] font-medium text-blue-700 flex items-center gap-1">
            <Clock className="w-3 h-3" /> Remaining
          </span>
          <p className="text-xl font-bold text-blue-800 mt-1">
            {Math.max(0, progress.total - progress.sent - progress.failed)}
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>Overall Completion</span>
          <span>{percent}%</span>
        </div>
        <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden border border-slate-200/60">
          <div
            className="bg-brand-600 h-full rounded-full transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      {/* Real-time Activity Log */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold text-slate-800">Live Delivery Log Stream</h4>
        <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200/80 bg-slate-900 text-slate-100 p-3 font-mono text-[11px] space-y-1.5">
          {progress.logs.length === 0 ? (
            <p className="text-slate-500 italic">No delivery logs yet. Messages will appear here as sent.</p>
          ) : (
            progress.logs.map((log, idx) => (
              <div key={idx} className="flex items-start justify-between border-b border-slate-800 pb-1 gap-2">
                <div className="flex items-center gap-2 truncate">
                  <span
                    className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                      log.status === 'sent' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-rose-950 text-rose-400 border border-rose-800'
                    }`}
                  >
                    {log.status}
                  </span>
                  <span className="text-slate-300 truncate">
                    {log.recipientName} &lt;{log.recipientEmail}&gt;
                  </span>
                  {log.error && <span className="text-rose-400 truncate">[{log.error}]</span>}
                </div>
                <span className="text-slate-500 text-[10px] shrink-0">
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
