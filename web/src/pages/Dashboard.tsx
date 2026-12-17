import React, { useState, useEffect } from 'react';
import { dashboardApi, batchApi } from '../api';
import { StatusBadge } from '../components/StatusBadge';
import {
  Award,
  Users,
  CheckCircle2,
  AlertTriangle,
  Plus,
  ArrowRight,
  FolderKanban,
  Search,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Clock,
  Calendar,
  Sparkles,
  Settings as SettingsIcon,
  Mail,
} from 'lucide-react';

interface DashboardProps {
  user?: { id: string; name: string; email: string };
  onSelectBatch: (batchId: string) => void;
  onNavigateToMailer?: () => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ user, onSelectBatch, onNavigateToMailer, showToast }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [newBatchName, setNewBatchName] = useState('');
  const [newEventName, setNewEventName] = useState('');
  const [creating, setCreating] = useState(false);

  // Search & Pagination State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | 'ALL'>(10);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadDashboard = async () => {
    try {
      const res = await dashboardApi.get();
      setData(res);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBatchName.trim()) return;
    setCreating(true);
    try {
      const b = await batchApi.create({ name: newBatchName.trim(), eventName: newEventName.trim() });
      showToast('success', 'Batch created', `Created batch ${b.name}`);
      setNewBatchName('');
      setNewEventName('');
      onSelectBatch(b.id);
    } catch (err: any) {
      showToast('error', 'Error creating batch', err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteBatch = async (batchId: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete "${name}"? This action cannot be undone.`)) {
      return;
    }
    setDeletingId(batchId);
    try {
      await batchApi.delete(batchId);
      showToast('info', 'Batch deleted', `Batch "${name}" was deleted.`);
      await loadDashboard();
    } catch (err: any) {
      showToast('error', 'Delete error', err.message);
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center text-slate-500 space-y-3">
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <span className="text-xs font-medium text-slate-400">Loading dashboard analytics...</span>
      </div>
    );
  }

  const metrics = data?.metrics || {};
  const recentBatches: any[] = data?.recentBatches || [];
  const emailAccount = data?.emailAccount;

  // Filter & Search
  const filteredBatches = recentBatches.filter((b: any) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.name.toLowerCase().includes(q) ||
      (b.event_name && b.event_name.toLowerCase().includes(q));
    const matchesStatus = statusFilter === 'ALL' || b.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const effectivePageSize = pageSize === 'ALL' ? filteredBatches.length || 1 : pageSize;
  const totalPages = Math.max(1, Math.ceil(filteredBatches.length / effectivePageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * effectivePageSize;
  const paginatedBatches =
    pageSize === 'ALL'
      ? filteredBatches
      : filteredBatches.slice(startIndex, startIndex + effectivePageSize);

  return (
    <div className="space-y-6 sm:space-y-8 animate-fadeIn">
      {user && (
        <div className="clean-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Welcome back, {user.name}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Personal workspace ({user.email}) — manage your certificate batches &amp; delivery reports
            </p>
          </div>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 mobile-metric-grid">
        {/* Total Recipients */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Recipients</span>
            <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center border border-brand-100">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {metrics.totalRecipients || 0}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">Across all batches</span>
          </div>
        </div>

        {/* Emails Sent */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Sent</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 tracking-tight">
              {metrics.sentRecipients || 0}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">Delivered successfully</span>
          </div>
        </div>

        {/* PDFs Generated */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">PDFs Ready</span>
            <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-100">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-sky-600 tracking-tight">
              {metrics.generatedCertificates || 0}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">Certificates rendered</span>
          </div>
        </div>

        {/* Pending */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pending</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-600 tracking-tight">
              {metrics.pendingRecipients || 0}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">Awaiting dispatch</span>
          </div>
        </div>

        {/* Failures */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between col-span-2 lg:col-span-1 mobile-metric-span-2 mobile-metric-span-reset">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Failures</span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-rose-600 tracking-tight">
              {metrics.failedRecipients || 0}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">Delivery issues</span>
          </div>
        </div>
      </div>



      {/* Account Notice if unverified */}
      {(!emailAccount || !emailAccount.is_verified) && (
        <div className="p-4 bg-amber-50/80 border border-amber-200/90 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <p className="text-xs sm:text-sm text-amber-900 leading-snug">
              <strong className="font-bold">Email Account Verification Required:</strong> Configure your Gmail App Password SMTP or Google OAuth in Settings before launching email batches.
            </p>
          </div>
        </div>
      )}

      {/* Create Batch Card */}
      <div className="clean-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-brand-50 border border-brand-100 flex items-center justify-center text-brand-600">
            <Plus className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Create New Certificate Batch</h3>
            <p className="text-xs text-slate-500">Initiate a new certificate generation & mailing pipeline</p>
          </div>
        </div>

        <form onSubmit={handleCreateBatch} className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-end pt-1">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Batch Name</label>
            <input
              type="text"
              required
              value={newBatchName}
              onChange={(e) => setNewBatchName(e.target.value)}
              placeholder="e.g. Annual Tech Symposium 2026"
              className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs transition-all placeholder:text-slate-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Event Name (Optional)</label>
            <div className="relative">
              <input
                type="text"
                value={newEventName}
                onChange={(e) => setNewEventName(e.target.value)}
                placeholder="e.g. Web Development Workshop"
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs transition-all placeholder:text-slate-400"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={creating || !newBatchName.trim()}
            className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold rounded-xl shadow-xs hover:shadow-sm flex items-center justify-center gap-2 transition-all duration-150 text-sm h-[42px]"
          >
            <Plus className="w-4 h-4" />
            <span>{creating ? 'Creating...' : 'Create & Open Batch'}</span>
          </button>
        </form>
      </div>

      {/* All Batches Table */}
      <div className="clean-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Certificate Batches History{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({filteredBatches.length}{filteredBatches.length !== recentBatches.length ? ` of ${recentBatches.length}` : ''})
                </span>
              </h3>
              <p className="text-xs text-slate-500">Manage and track your certificate campaigns</p>
            </div>
          </div>

          {/* Search & Filter Controls */}
          <div className="flex flex-col xs:flex-row xs:flex-wrap items-stretch xs:items-center gap-2.5 w-full md:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search batches..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs w-full sm:w-52"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="py-1.5 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-brand-500 shadow-xs w-full xs:w-auto"
            >
              <option value="ALL">All Statuses</option>
              <option value="COMPLETED">Completed</option>
              <option value="SENDING">Sending</option>
              <option value="DRAFT">Draft</option>
              <option value="PAUSED">Paused</option>
            </select>
          </div>
        </div>

        {recentBatches.length === 0 ? (
          <div className="text-center py-12 text-slate-400 text-sm space-y-2">
            <FolderKanban className="w-8 h-8 mx-auto opacity-40 text-slate-400" />
            <p>No certificate batches created yet. Use the form above to start your first batch.</p>
          </div>
        ) : filteredBatches.length === 0 ? (
          <div className="text-center py-10 text-slate-400 text-sm space-y-2">
            <Search className="w-6 h-6 mx-auto opacity-40" />
            <p>No batches found matching "{searchQuery}".</p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full text-left text-sm text-slate-700 responsive-table">
                <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Batch Name</th>
                    <th className="px-4 py-3">Event Name</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Recipients Progress</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {paginatedBatches.map((b: any) => {
                    const s = b.summary || {};
                    return (
                      <tr key={b.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3">
                          <button
                            onClick={() => onSelectBatch(b.id)}
                            className="font-semibold text-slate-900 hover:text-brand-600 text-left transition-colors"
                          >
                            {b.name}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-slate-500 text-xs">
                          {b.event_name ? (
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              {b.event_name}
                            </span>
                          ) : (
                            <span className="text-slate-300">&mdash;</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={b.status} />
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-medium text-slate-700">
                              <span className="text-emerald-600 font-semibold">{s.sent || 0} sent</span> / {s.total || 0} total
                            </span>
                            {s.pending > 0 && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                                {s.pending} pending
                              </span>
                            )}
                            {s.failed > 0 && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                                {s.failed} failed
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => onSelectBatch(b.id)}
                              className="px-3 py-1 bg-brand-50 hover:bg-brand-600 text-brand-700 hover:text-white border border-brand-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all"
                            >
                              <span>Open</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              disabled={deletingId === b.id}
                              onClick={() => handleDeleteBatch(b.id, b.name)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Delete batch"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <span>
                  Showing{' '}
                  <strong className="font-semibold text-slate-800">
                    {filteredBatches.length === 0 ? 0 : startIndex + 1}–
                    {Math.min(startIndex + effectivePageSize, filteredBatches.length)}
                  </strong>{' '}
                  of <strong className="font-semibold text-slate-800">{filteredBatches.length}</strong> batches
                </span>
                <span className="text-slate-300">|</span>
                <div className="flex items-center gap-1">
                  <span>Per page:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      const val = e.target.value === 'ALL' ? 'ALL' : Number(e.target.value);
                      setPageSize(val);
                      setCurrentPage(1);
                    }}
                    className="bg-white border border-slate-200 rounded-lg px-2 py-0.5 text-xs font-medium text-slate-700 shadow-2xs"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value="ALL">All</option>
                  </select>
                </div>
              </div>

              {pageSize !== 'ALL' && totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safeCurrentPage <= 1}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
                    title="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  <div className="px-3 py-1 font-medium text-slate-700">
                    Page {safeCurrentPage} of {totalPages}
                  </div>

                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safeCurrentPage >= totalPages}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent transition-colors"
                    title="Next page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
