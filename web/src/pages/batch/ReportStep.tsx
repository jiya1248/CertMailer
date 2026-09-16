import React, { useState, useEffect } from 'react';
import { recipientsApi, sendApi } from '../../api';
import { StatusBadge } from '../../components/StatusBadge';
import { Download, Search, RefreshCw, Send, ExternalLink } from 'lucide-react';

interface ReportStepProps {
  batch: any;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const ReportStep: React.FC<ReportStepProps> = ({ batch, showToast }) => {
  const [recipients, setRecipients] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [resendingId, setResendingId] = useState<string | null>(null);

  const fetchRecipients = async () => {
    try {
      const data = await recipientsApi.list(batch.id);
      setRecipients(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchRecipients();
  }, [batch.id]);

  const handleManualResend = async (recipient: any) => {
    setResendingId(recipient.id);
    try {
      await sendApi.resendRecipient(recipient.id, recipient.email_status === 'SENT');
      showToast('success', 'Email resent', `Resent certificate email to ${recipient.email}`);
      fetchRecipients();
    } catch (err: any) {
      showToast('error', 'Resend error', err.message);
    } finally {
      setResendingId(null);
    }
  };

  const filteredRecipients = recipients.filter((r) => {
    const matchSearch =
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.email.toLowerCase().includes(search.toLowerCase());

    if (filterStatus === 'ALL') return matchSearch;
    if (filterStatus === 'SENT') return matchSearch && r.email_status === 'SENT';
    if (filterStatus === 'FAILED') return matchSearch && (r.email_status === 'FAILED' || r.cert_status === 'FAILED');
    if (filterStatus === 'PENDING') return matchSearch && r.email_status === 'PENDING';
    if (filterStatus === 'SKIPPED') return matchSearch && r.skipped === 1;
    return matchSearch;
  });

  const exportCsv = () => {
    const headers = ['Row Index', 'Name', 'Email', 'Cert Status', 'Email Status', 'Attempts', 'Sent At', 'Error'];
    const rows = filteredRecipients.map((r) => [
      r.row_index,
      `"${r.name.replace(/"/g, '""')}"`,
      `"${r.email}"`,
      r.cert_status,
      r.email_status,
      r.email_attempts,
      r.sent_at || '',
      `"${(r.last_email_error || r.cert_error || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${batch.name}_Report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="glass-panel p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Step 10: Full Execution Report & Audit History</h2>
          <p className="text-sm text-slate-500">
            Complete per-recipient delivery history, error logs, and CSV report export.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={exportCsv}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV Report</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="glass-panel p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or email..."
            className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto">
          {['ALL', 'SENT', 'FAILED', 'PENDING', 'SKIPPED'].map((st) => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                filterStatus === st
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Recipient Report Table */}
      <div className="glass-panel p-6 space-y-4">
        <div className="overflow-x-auto max-h-[600px] rounded-xl border border-slate-200">
          <table className="w-full text-left text-sm text-slate-700">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase border-b border-slate-200 sticky top-0">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Cert Status</th>
                <th className="px-4 py-3">Email Status</th>
                <th className="px-4 py-3">Attempts</th>
                <th className="px-4 py-3">Sent Timestamp</th>
                <th className="px-4 py-3">Error / Reason</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredRecipients.map((r) => (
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
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{r.email_attempts}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {r.sent_at ? new Date(r.sent_at).toLocaleString() : '&mdash;'}
                  </td>
                  <td className="px-4 py-3 text-xs text-rose-600 max-w-xs truncate">
                    {r.last_email_error || r.cert_error || r.skip_reason || '&mdash;'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {r.cert_status === 'GENERATED' && (
                        <a
                          href={`/api/recipients/${r.id}/certificate`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 text-slate-400 hover:text-brand-600 transition-colors"
                          title="View Certificate PDF"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        onClick={() => handleManualResend(r)}
                        disabled={resendingId === r.id}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded text-xs font-medium flex items-center gap-1 transition-colors"
                        title="Resend Certificate Email"
                      >
                        <Send className="w-3 h-3" />
                        <span>Resend</span>
                      </button>
                    </div>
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
