import React, { useState, useEffect } from 'react';
import { recipientsApi, settingsApi } from '../../api';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ShieldCheck, Send, AlertOctagon, Download, ExternalLink, CheckCircle2, FileText, Mail } from 'lucide-react';

interface ReviewStepProps {
  batch: any;
  onNext: () => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const ReviewStep: React.FC<ReviewStepProps> = ({ batch, onNext, showToast }) => {
  const [recipients, setRecipients] = useState<any[]>([]);
  const [emailAccount, setEmailAccount] = useState<any>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  useEffect(() => {
    recipientsApi.list(batch.id).then(setRecipients);
    settingsApi.getEmailAccount().then(setEmailAccount);
  }, [batch.id]);

  const isConfirmed = Boolean(batch.confirmed_at);
  const isAccountVerified = Boolean(emailAccount?.is_verified);
  const totalCertsGenerated = recipients.filter((r) => r.cert_status === 'GENERATED').length;
  const readyToSend = recipients.filter((r) => r.cert_status === 'GENERATED' && r.email_status !== 'SENT' && !r.skipped).length;

  const canLaunch = isConfirmed && isAccountVerified && readyToSend > 0;

  const handleLaunch = () => {
    setShowConfirmModal(false);
    onNext();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-fadeIn">
      {/* Step Header */}
      <div className="clean-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-brand-50 text-brand-700 border border-brand-200">
              Step 8 of 10
            </span>
            <span className="text-xs font-semibold text-slate-400">Pre-flight Audit</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Launch Review & Final Verification</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Audit generated recipient certificates and verify outbound email infrastructure before launching the automated batch send.
          </p>
        </div>
        <button
          onClick={() => setShowConfirmModal(true)}
          disabled={!canLaunch}
          className="px-6 py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-40 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs hover:shadow-sm flex items-center justify-center gap-2 transition-all self-start md:self-auto"
        >
          <Send className="w-4 h-4" />
          <span>Launch Send to All ({readyToSend})</span>
        </button>
      </div>

      {/* Pre-flight Checks Summary Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Email Account Status */}
        <div
          className={`clean-card p-4 sm:p-5 flex items-center gap-3.5 border ${
            isAccountVerified ? 'border-emerald-200/90 bg-emerald-50/40' : 'border-rose-200/90 bg-rose-50/40'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
              isAccountVerified ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
            }`}
          >
            <Mail className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Email Account</div>
            <div className="text-sm font-bold text-slate-900 truncate">
              {isAccountVerified ? emailAccount.from_email : 'Account Not Verified'}
            </div>
            <div className="text-[11px] text-slate-500">
              {isAccountVerified ? 'Verified & ready' : 'Configure in Settings'}
            </div>
          </div>
        </div>

        {/* Test Checklist Status */}
        <div
          className={`clean-card p-4 sm:p-5 flex items-center gap-3.5 border ${
            isConfirmed ? 'border-emerald-200/90 bg-emerald-50/40' : 'border-amber-200/90 bg-amber-50/40'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
              isConfirmed ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Safety Checklist</div>
            <div className="text-sm font-bold text-slate-900 truncate">
              {isConfirmed ? 'Confirmed by Operator' : 'Pending Test Send'}
            </div>
            <div className="text-[11px] text-slate-500">
              {isConfirmed ? 'All 5 checks passed' : 'Complete Step 7 first'}
            </div>
          </div>
        </div>

        {/* Certificates Status */}
        <div className="clean-card p-4 sm:p-5 flex items-center gap-3.5 border border-slate-200">
          <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center flex-shrink-0 border border-brand-100">
            <Download className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">PDF Certificates</div>
            <div className="text-sm font-bold text-slate-900 truncate">
              {totalCertsGenerated} of {recipients.length} Ready
            </div>
            <div className="text-[11px] text-slate-500">
              {readyToSend} recipient(s) queued for delivery
            </div>
          </div>
        </div>
      </div>

      {!canLaunch && (
        <div className="p-4 bg-amber-50/90 border border-amber-200/90 rounded-2xl flex items-start gap-3 text-amber-800 text-xs shadow-2xs">
          <AlertOctagon className="w-5 h-5 flex-shrink-0 text-amber-600 mt-0.5" />
          <div>
            <strong className="font-bold text-amber-900">Preconditions must be fulfilled before launch:</strong>
            <ul className="list-disc list-inside mt-1.5 space-y-0.5 text-amber-800">
              {!isAccountVerified && <li>Configure and verify your email account in Settings</li>}
              {!isConfirmed && <li>Complete Step 7 Test Send & Checklist verification</li>}
              {readyToSend === 0 && <li>Ensure recipient certificates are generated</li>}
            </ul>
          </div>
        </div>
      )}

      {/* Recipient Audit Table */}
      <div className="clean-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">Pre-flight Recipient Audit</h3>
            <p className="text-xs text-slate-500">Verify names and PDF attachment files for this batch</p>
          </div>
        </div>

        <div className="overflow-x-auto max-h-96 rounded-xl border border-slate-200/90">
          <table className="w-full text-left text-xs sm:text-sm text-slate-700">
            <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200 sticky top-0">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Recipient</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Cert Status</th>
                <th className="px-4 py-3">Email Status</th>
                <th className="px-4 py-3 text-right">Certificate PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {recipients.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{r.row_index}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{r.name}</td>
                  <td className="px-4 py-3 font-mono text-slate-500 text-xs">{r.email}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.cert_status} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.email_status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {r.cert_status === 'GENERATED' ? (
                      <a
                        href={`/api/recipients/${r.id}/certificate`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700 font-semibold"
                      >
                        <span>View PDF</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-xs text-slate-300">&mdash;</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Typed Confirmation Modal */}
      <ConfirmDialog
        isOpen={showConfirmModal}
        title="Confirm Launch Batch Email Send"
        message={`Are you ready to begin sending personalized certificate emails to all ${readyToSend} recipients in this batch?`}
        confirmText="Launch Send"
        requiredTypedText="SEND"
        onConfirm={handleLaunch}
        onCancel={() => setShowConfirmModal(false)}
      />
    </div>
  );
};
