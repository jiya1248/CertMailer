import React, { useState, useEffect } from 'react';
import { dashboardApi, batchApi } from '../api';
import { StatusBadge } from '../components/StatusBadge';
import {
  Award,
  Users,
  CheckCircle,
  AlertTriangle,
  Plus,
  ArrowRight,
  FolderKanban,
  Search,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Clock,
} from 'lucide-react';

interface DashboardProps {
  onSelectBatch: (batchId: string) => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ onSelectBatch, showToast }) => {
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
    if (!newBatchName) return;
    setCreating(true);
    try {
      const b = await batchApi.create({ name: newBatchName, eventName: newEventName });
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
      <div className="p-8 text-center text-slate-500">
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
        <span>Loading dashboard analytics...</span>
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
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="glass-panel p-5 border-l-4 border-l-brand-500">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Total Recipients</span>
            <Users className="w-4 h-4 text-brand-500" />
          </div>
          <div className="text-3xl font-black text-slate-900 mt-2">{metrics.totalRecipients}</div>
        </div>

        <div className="glass-panel p-5 border-l-4 border-l-emerald-500">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Emails Sent</span>
            <CheckCircle className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-3xl font-black text-emerald-600 mt-2">{metrics.sentRecipients}</div>
        </div>

        <div className="glass-panel p-5 border-l-4 border-l-sky-500">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">PDFs Generated</span>
            <Award className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-3xl font-black text-sky-600 mt-2">{metrics.generatedCertificates}</div>
        </div>

        <div className="glass-panel p-5 border-l-4 border-l-amber-500">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Pending</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-3xl font-black text-amber-600 mt-2">{metrics.pendingRecipients || 0}</div>
        </div>

        <div className="glass-panel p-5 border-l-4 border-l-rose-500">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Failures</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-3xl font-black text-rose-600 mt-2">{metrics.failedRecipients}</div>
        </div>
      </div>

      {/* Account Notice if unverified */}
      {(!emailAccount || !emailAccount.is_verified) && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
            <p className="text-xs text-amber-800">
              <strong className="font-bold">Email Account Setup Required:</strong> Please configure and verify your Gmail App Password SMTP settings in Settings before sending batches.
            </p>
          </div>
        </div>
      )}

      {/* Create Batch Card */}
      <div className="glass-panel p-6 space-y-4">
        <h3 className="text-lg font-bold text-slate-900">Create New Certificate Batch</h3>
        <form onSubmit={handleCreateBatch} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Batch Name</label>
            <input
              type="text"
              required
              value={newBatchName}
              onChange={(e) => setNewBatchName(e.target.value)}
              placeholder="e.g. Annual Tech Symposium 2026"
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Event Name (Optional)</label>
            <input
              type="text"
              value={newEventName}
              onChange={(e) => setNewEventName(e.target.value)}
              placeholder="e.g. National Web Development Workshop"
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <button
            type="submit"
            disabled={creating || !newBatchName}
            className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold rounded-xl shadow-lg shadow-brand-600/20 flex items-center justify-center gap-2 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Create & Open Batch</span>
          </button>
        </form>
      </div>

      {/* All Batches Table */}
      <div className="glass-panel p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-brand-600" />
            <h3 className="text-lg font-bold text-slate-900">
              Certificate Batches History{' '}
              <span className="text-sm font-normal text-slate-500">
                ({filteredBatches.length}{filteredBatches.length !== recentBatches.length ? ` of ${recentBatches.length}` : ''})
              </span>
            </h3>
          </div>

          {/* Search & Filter Controls */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search batches..."
                className="pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 w-48 md:w-56"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="py-1.5 px-3 text-xs bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:border-brand-500"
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
          <div className="text-center py-8 text-slate-500 text-sm">
            No certificate batches created yet. Use the form above to start your first batch.
          </div>
        ) : filteredBatches.length === 0 ? (
          <div className="text-center py-8 text-slate-400 text-sm">
            No batches matching "{searchQuery}".
          </div>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm text-slate-700">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase border-b border-slate-200">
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
                      <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 font-semibold text-slate-900">{b.name}</td>
                        <td className="px-4 py-3 text-slate-500">{b.event_name || '—'}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={b.status} />
                        </td>
                        <td className="px-4 py-3 text-xs font-mono">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>
                              <span className="text-emerald-600 font-semibold">{s.sent || 0} sent</span> / {s.total || 0} total
                            </span>
                            {s.pending > 0 && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                {s.pending} pending
                              </span>
                            )}
                            {s.failed > 0 && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                {s.failed} failed
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => onSelectBatch(b.id)}
                              className="px-3 py-1 bg-brand-50 hover:bg-brand-600 text-brand-600 hover:text-white border border-brand-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                            >
                              <span>Open</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              disabled={deletingId === b.id}
                              onClick={() => handleDeleteBatch(b.id, b.name)}
                              className="p-1 text-slate-400 hover:text-rose-600 transition-colors rounded"
                              title="Delete batch"
                            >
                              <Trash2 className="w-4 h-4" />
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
                    className="bg-white border border-slate-200 rounded px-1.5 py-0.5 text-xs font-medium text-slate-700"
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
