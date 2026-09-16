import React, { useState, useEffect } from 'react';
import { recipientsApi, settingsApi } from '../../api';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ShieldCheck, Send, AlertOctagon, Download, ExternalLink } from 'lucide-react';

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
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="glass-panel p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Step 8: Pre-flight Audit & Launch Review</h2>
          <p className="text-sm text-slate-500">
            Final review of recipient certificates and email accounts before executing the automated batch send.
          </p>
        </div>
        <button
          onClick={() => setShowConfirmModal(true)}
          disabled={!canLaunch}
          className="px-6 py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-40 text-white rounded-xl font-semibold shadow-lg shadow-brand-600/30 flex items-center gap-2 transition-all"
        >
          <Send className="w-5 h-5" />
          <span>Launch Send to All ({readyToSend} Recipients)</span>
        </button>
      </div>

      {/* Pre-flight Checks Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          className={`glass-panel p-4 flex items-center gap-3 border ${
            isAccountVerified ? 'border-emerald-200 bg-emerald-50/80' : 'border-rose-200 bg-rose-50/80'
          }`}
        >
          <ShieldCheck className={`w-6 h-6 ${isAccountVerified ? 'text-emerald-600' : 'text-rose-600'}`} />
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase">Email Account</div>
            <div className="text-sm font-bold text-slate-900">
              {isAccountVerified ? emailAccount.from_email : 'Account Not Verified'}
            </div>
          </div>
        </div>

        <div
          className={`glass-panel p-4 flex items-center gap-3 border ${
            isConfirmed ? 'border-emerald-200 bg-emerald-50/80' : 'border-amber-200 bg-amber-50/80'
          }`}
        >
          <ShieldCheck className={`w-6 h-6 ${isConfirmed ? 'text-emerald-600' : 'text-amber-600'}`} />
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase">Test Checklist</div>
            <div className="text-sm font-bold text-slate-900">
              {isConfirmed ? 'Confirmed by Operator' : 'Pending Test Send'}
            </div>
          </div>
        </div>

        <div className="glass-panel p-4 flex items-center gap-3 border border-slate-200">
          <Download className="w-6 h-6 text-brand-600" />
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase">Generated Certificates</div>
            <div className="text-sm font-bold text-slate-900">
              {totalCertsGenerated} of {recipients.length} Ready
            </div>
          </div>
        </div>
      </div>

      {!canLaunch && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-3 text-amber-800 text-xs">
          <AlertOctagon className="w-5 h-5 flex-shrink-0 text-amber-600" />
          <div>
            <strong className="font-bold">Send to All is disabled until preconditions are met:</strong>
            <ul className="list-disc list-inside mt-1 space-y-0.5">
              {!isAccountVerified && <li>Configure and verify your email account in Settings</li>}
              {!isConfirmed && <li>Complete Step 7 Test Send & Checklist verification</li>}
              {readyToSend === 0 && <li>Ensure recipient certificates are generated</li>}
            </ul>
          </div>
        </div>
      )}

      {/* Recipient Audit Table */}
      <div className="glass-panel p-6 space-y-4">
        <h3 className="text-base font-bold text-slate-900">Pre-flight Recipient Audit</h3>
        <div className="overflow-x-auto max-h-96 rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm text-slate-700">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase border-b border-slate-200 sticky top-0">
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
                <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{r.row_index}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{r.name}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{r.email}</td>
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
                        className="inline-flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700 font-medium"
                      >
                        <span>View PDF</span>
                        <ExternalLink className="w-3 h-3" />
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

      {/* Typed Confirmation Modal */}
      <ConfirmDialog
        isOpen={showConfirmModal}
        title="Confirm Launch Batch Email Send"
        message={`Are you sure you want to launch sending personalized certificate emails to ${readyToSend} recipients?`}
        confirmText="Launch Send"
        requiredTypedText="SEND"
        onConfirm={handleLaunch}
        onCancel={() => setShowConfirmModal(false)}
      />
    </div>
  );
};
