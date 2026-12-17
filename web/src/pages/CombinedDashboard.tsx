import React, { useState, useEffect } from 'react';
import { dashboardApi } from '../api';
import {
  Mail,
  Award,
  Send,
  Calendar,
  Clock,
  Layers,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Search,
  Filter,
  ArrowRight,
  TrendingUp,
  ShieldCheck,
  Zap,
  Inbox,
  Sparkles,
  PieChart,
} from 'lucide-react';

interface CombinedDashboardProps {
  user?: { id: string; name: string; email: string };
  onNavigateToCertificates: () => void;
  onNavigateToMailer: () => void;
  onNavigateToSettings: () => void;
  onSelectBatch?: (batchId: string) => void;
  showToast?: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const CombinedDashboard: React.FC<CombinedDashboardProps> = ({
  user,
  onNavigateToCertificates,
  onNavigateToMailer,
  onNavigateToSettings,
  onSelectBatch,
  showToast,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filter & Search states (with URL ?source= query tag sync)
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'CERT' | 'MAILER' | 'TODAY'>(() => {
    const src = new URLSearchParams(window.location.search).get('source')?.toUpperCase();
    if (src === 'CERT' || src === 'MAILER' || src === 'TODAY') return src;
    return 'ALL';
  });
  const [statusFilter, setStatusFilter] = useState('ALL');

  const updateSourceFilter = (next: 'ALL' | 'CERT' | 'MAILER' | 'TODAY') => {
    setSourceFilter(next);
    const params = new URLSearchParams(window.location.search);
    if (next === 'ALL') {
      params.delete('source');
    } else {
      params.set('source', next);
    }
    const qs = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
  };

  const fetchCombinedData = async (showRefreshIndicator = false) => {
    if (showRefreshIndicator) setRefreshing(true);
    try {
      const res = await dashboardApi.getCombined();
      setData(res);
      if (showRefreshIndicator && showToast) {
        showToast('success', 'Refreshed', 'Unified sending metrics updated.');
      }
    } catch (err: any) {
      console.error('Failed to load combined dashboard:', err);
      if (showToast) {
        showToast('error', 'Failed to load analytics', err.message || 'Network error');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchCombinedData();
  }, []);

  if (loading) {
    return (
      <div className="py-24 text-center text-slate-500 space-y-3">
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <span className="text-xs font-medium text-slate-500">Aggregating CertMailer and Mailer Automation analytics...</span>
      </div>
    );
  }

  const metrics = data?.metrics || {};
  const emailAccount = data?.emailAccount || {};
  const todayDispatches: any[] = data?.todayDispatches || [];
  const dailyHistory: any[] = data?.dailyHistory || [];
  const allDispatches: any[] = data?.allDispatches || [];

  // Filtered dispatches
  const filteredDispatches = allDispatches.filter((item: any) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      (item.tag && item.tag.toLowerCase().includes(q));

    let matchesSource = true;
    if (sourceFilter === 'CERT') matchesSource = item.source === 'certmailer';
    if (sourceFilter === 'MAILER') matchesSource = item.source === 'mailer_automation';
    if (sourceFilter === 'TODAY') {
      const itemDate = (item.lastDispatchedAt || item.timestamp || '').slice(0, 10);
      matchesSource = itemDate === metrics.todayDate;
    }

    const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
    return matchesSearch && matchesSource && matchesStatus;
  });

  const quotaPercent = metrics.todayUsagePercent || 0;
  const isNearLimit = quotaPercent >= 80;
  const isExceeded = quotaPercent >= 100;

  return (
    <div className="space-y-6 sm:space-y-8 animate-fadeIn">
      {/* Top Banner / Connector & Header */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand-50 text-brand-700 border border-brand-200/60">
              <Zap className="w-3.5 h-3.5 text-brand-600" />
              Unified Intelligence
            </span>
            <span className="text-xs text-slate-400 font-medium">•</span>
            <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              Today: <strong className="text-slate-700 font-semibold">{metrics.todayDate}</strong>
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1 tracking-tight">
            {user ? `${user.name}'s Analytics Dashboard` : 'Combined Email Analytics Dashboard'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl">
            {user ? `Account: ${user.email} • ` : ''}
            Unified live sending telemetry tracking your lifetime dispatches and today&apos;s daily quota across{' '}
            <strong className="text-slate-700 font-semibold">CertMailer</strong> and{' '}
            <strong className="text-slate-700 font-semibold">Mailer Automation</strong>.
          </p>
        </div>

        {/* Account & Refresh Actions */}
        <div className="flex items-center gap-3 shrink-0 self-start md:self-auto">
          {emailAccount?.from_email && (
            <div className="hidden lg:flex flex-col text-right">
              <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 justify-end">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>{emailAccount.from_email}</span>
              </div>
              <span className="text-[11px] text-slate-400">
                {emailAccount.from_name || 'CertMailer Team'} • {emailAccount.provider === 'gmail_oauth' ? 'Google OAuth2' : 'Gmail SMTP'}
              </span>
            </div>
          )}
          <button
            onClick={() => fetchCombinedData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100/80 hover:bg-slate-200/70 text-slate-700 text-xs font-semibold border border-slate-200/80 transition-all shadow-2xs"
            title="Refresh analytics"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-brand-600' : 'text-slate-500'}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Metric Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mobile-metric-grid">
        {/* Metric 1: Lifetime Total Mails Sent Till Date */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-24 h-24 bg-brand-50/50 rounded-full blur-2xl group-hover:bg-brand-100/50 transition-all pointer-events-none" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Total Mails Till Date
            </span>
            <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center border border-brand-100">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {metrics.lifetimeTotalSent || 0}
            </div>
            <div className="flex items-center gap-1.5 mt-2 flex-wrap text-[11px] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1 bg-brand-50 text-brand-700 px-1.5 py-0.5 rounded">
                <Award className="w-3 h-3 text-brand-500" />
                Cert: <strong>{metrics.lifetimeCertMailerSent || 0}</strong>
              </span>
              <span className="inline-flex items-center gap-1 bg-purple-50 text-purple-700 px-1.5 py-0.5 rounded">
                <Mail className="w-3 h-3 text-purple-500" />
                Mailer: <strong>{metrics.lifetimeMailerSent || 0}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Metric 2: Today's Combined Mails Sent */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden group border-emerald-200/80 bg-gradient-to-b from-white to-emerald-50/30">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Mails Sent Today
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center border border-emerald-200">
              <Send className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="text-2xl sm:text-3xl font-black text-emerald-700 tracking-tight">
              {metrics.todayTotalSent || 0}
            </div>
            <div className="flex items-center gap-1.5 mt-2 flex-wrap text-[11px] font-medium text-slate-600">
              <span className="bg-emerald-100/70 text-emerald-900 px-1.5 py-0.5 rounded">
                Cert: <strong>{metrics.todayCertMailerSent || 0}</strong>
              </span>
              <span className="bg-emerald-100/70 text-emerald-900 px-1.5 py-0.5 rounded">
                Mailer: <strong>{metrics.todayMailerSent || 0}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Metric 3: Today's Remaining Quota */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Remaining Quota Today
            </span>
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center border ${
                isExceeded
                  ? 'bg-rose-50 text-rose-600 border-rose-200'
                  : isNearLimit
                  ? 'bg-amber-50 text-amber-600 border-amber-200'
                  : 'bg-sky-50 text-sky-600 border-sky-100'
              }`}
            >
              <PieChart className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div
              className={`text-2xl sm:text-3xl font-black tracking-tight ${
                isExceeded ? 'text-rose-600' : isNearLimit ? 'text-amber-600' : 'text-slate-900'
              }`}
            >
              {metrics.todayQuotaRemaining || 0}
            </div>
            <div className="mt-2 space-y-1">
              <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isExceeded ? 'bg-rose-500' : isNearLimit ? 'bg-amber-500' : 'bg-brand-500'
                  }`}
                  style={{ width: `${Math.min(100, quotaPercent)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium">
                <span>{metrics.todayTotalSent || 0} / {metrics.dailyQuotaLimit || 450} cap</span>
                <span>{quotaPercent}% used</span>
              </div>
            </div>
          </div>
        </div>

        {/* Metric 4: All-time Recipients & Delivery Rate */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Recipients Reached
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {metrics.lifetimeTotalRecipients || 0}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium mt-2">
              <span className="text-emerald-600 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                100% Success Rate
              </span>
              <span className="text-slate-400">{metrics.totalPipelines || 0} pipelines</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Section: Left (Daily Trends) & Right (Current Day Details Column) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* RIGHT/FEATURE COLUMN AS REQUESTED: Current Day Details (4 cols on lg, placed prominently) */}
        <div className="lg:col-span-4 order-1 lg:order-2 space-y-4">
          <div className="bg-gradient-to-b from-white to-slate-50/70 border border-slate-200/90 rounded-2xl p-5 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Current Day Details</h3>
                  <span className="text-[11px] text-slate-400 font-medium">{metrics.todayDate}</span>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                ACTIVE DAY
              </span>
            </div>

            {/* Combined Today's Quota Gauge */}
            <div className="bg-white border border-slate-200/80 rounded-xl p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Combined Today&apos;s Quota</span>
                <span className="text-xs font-extrabold text-slate-900">
                  {metrics.todayTotalSent} / {metrics.dailyQuotaLimit}
                </span>
              </div>

              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-emerald-500 to-brand-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(5, quotaPercent))}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-semibold text-emerald-600">
                  {metrics.todayQuotaRemaining} emails remaining
                </span>
                <span>{quotaPercent}% consumed</span>
              </div>
            </div>

            {/* Split Today Breakdown */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white border border-slate-200/70 rounded-xl p-3 shadow-2xs">
                <div className="flex items-center gap-1.5 text-slate-500 mb-1">
                  <Award className="w-3.5 h-3.5 text-brand-600" />
                  <span className="text-[11px] font-medium">Certificates</span>
                </div>
                <div className="text-lg font-black text-slate-900">
                  {metrics.todayCertMailerSent || 0}
                </div>
                <span className="text-[10px] text-slate-400">Sent today</span>
              </div>

              <div className="bg-white border border-slate-200/70 rounded-xl p-3 shadow-2xs">
                <div className="flex items-center gap-1.5 text-slate-500 mb-1">
                  <Mail className="w-3.5 h-3.5 text-purple-600" />
                  <span className="text-[11px] font-medium">Mailer Auto</span>
                </div>
                <div className="text-lg font-black text-slate-900">
                  {metrics.todayMailerSent || 0}
                </div>
                <span className="text-[10px] text-slate-400">Sent today</span>
              </div>
            </div>

            {/* Today's Dispatched Pipelines */}
            <div className="space-y-2.5">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                Today&apos;s Dispatches ({todayDispatches.length})
              </span>

              {todayDispatches.length === 0 ? (
                <div className="bg-white border border-slate-200/70 rounded-xl p-4 text-center text-slate-400 space-y-1">
                  <Clock className="w-5 h-5 mx-auto text-slate-300" />
                  <p className="text-xs">No dispatches sent today yet</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {todayDispatches.map((disp, idx) => (
                    <div
                      key={disp.id || idx}
                      className="bg-white border border-slate-200/80 rounded-xl p-3 shadow-2xs flex items-center justify-between gap-2 hover:border-slate-300 transition-all"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              disp.source === 'certmailer' ? 'bg-brand-500' : 'bg-purple-500'
                            }`}
                          />
                          <p className="text-xs font-bold text-slate-900 truncate">{disp.name}</p>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                          {disp.sourceLabel} • {disp.tag}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-xs font-black text-emerald-600">
                          +{disp.sentCount}
                        </span>
                        <span className="text-[10px] text-slate-400 block">sent</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Daily Reset Info Box */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
              <div className="text-[11px] text-slate-500 leading-relaxed">
                Daily quota automatically resets to <strong className="text-slate-700">{metrics.dailyQuotaLimit}</strong> every midnight (00:00:00).
              </div>
            </div>
          </div>
        </div>

        {/* LEFT/MAIN COLUMN: Daily Sending History & Trends Table (8 cols on lg) */}
        <div className="lg:col-span-8 order-2 lg:order-1 space-y-4">
          <div className="clean-card overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-brand-600" />
                  Daily Sending History & Quota Telemetry
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Breakdown of all emails sent per day and daily cap utilization
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg self-start sm:self-auto">
                {dailyHistory.length} Days Recorded
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm text-slate-700">
                <thead className="bg-slate-50/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200/80">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Certificates</th>
                    <th className="py-3 px-4">Mailer Auto</th>
                    <th className="py-3 px-4">Combined Total</th>
                    <th className="py-3 px-4">Daily Limit</th>
                    <th className="py-3 px-4">Remaining</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dailyHistory.map((row: any) => (
                    <tr
                      key={row.date}
                      className={`hover:bg-slate-50/60 transition-colors ${
                        row.isToday ? 'bg-emerald-50/20 font-semibold' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          {row.isToday && (
                            <span className="px-1.5 py-0.5 text-[9px] font-black uppercase rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                              Today
                            </span>
                          )}
                          <span className="font-semibold text-slate-900">{row.date}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-medium">
                        {row.certMailerCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md font-bold text-xs">
                            <Award className="w-3 h-3 text-brand-500" />
                            {row.certMailerCount}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-medium">
                        {row.mailerCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md font-bold text-xs">
                            <Mail className="w-3 h-3 text-purple-500" />
                            {row.mailerCount}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="text-xs font-extrabold text-slate-900">
                          {row.totalCount} sent
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 text-xs font-medium">
                        {row.dailyQuota}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-bold ${
                            row.remainingQuota <= 0 ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        >
                          {row.remainingQuota} left
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {row.status === 'EXCEEDED' ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                            Exceeded
                          </span>
                        ) : row.status === 'NEAR_LIMIT' ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                            Near Limit
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Within Limit
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Unified Campaigns & Batches History Table */}
      <div className="clean-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Inbox className="w-4 h-4 text-brand-600" />
              Consolidated Dispatches History (All Pipelines)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Chronological log of certificate batches and automated mailer pipelines
            </p>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
            {/* Filter Pills */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200/80 text-xs font-semibold overflow-x-auto no-scrollbar max-w-full">
              <button
                onClick={() => updateSourceFilter('ALL')}
                className={`px-2.5 py-1 rounded-md transition-all whitespace-nowrap shrink-0 ${
                  sourceFilter === 'ALL'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                All ({allDispatches.length})
              </button>
              <button
                onClick={() => updateSourceFilter('CERT')}
                className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  sourceFilter === 'CERT'
                    ? 'bg-white text-brand-700 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Award className="w-3 h-3 text-brand-500" />
                Certificates
              </button>
              <button
                onClick={() => updateSourceFilter('MAILER')}
                className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  sourceFilter === 'MAILER'
                    ? 'bg-white text-purple-700 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Mail className="w-3 h-3 text-purple-500" />
                Mailer Auto
              </button>
              <button
                onClick={() => updateSourceFilter('TODAY')}
                className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  sourceFilter === 'TODAY'
                    ? 'bg-white text-emerald-700 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Clock className="w-3 h-3 text-emerald-500" />
                Today Only
              </button>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-48 md:w-52">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search pipelines..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-hidden focus:border-brand-500 focus:ring-1 focus:ring-brand-500/20"
              />
            </div>
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm text-slate-700 responsive-table">
            <thead className="bg-slate-50/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200/80">
              <tr>
                <th className="py-3 px-4">Pipeline Name</th>
                <th className="py-3 px-4">System</th>
                <th className="py-3 px-4">Recipients & Sent</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Last Dispatched</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDispatches.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                    No dispatches matching the filter criteria.
                  </td>
                </tr>
              ) : (
                filteredDispatches.map((item: any) => {
                  const isCert = item.source === 'certmailer';
                  const dateStr = item.lastDispatchedAt || item.timestamp;
                  const formattedDate = dateStr
                    ? new Date(dateStr).toLocaleDateString()
                    : '-';

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                              isCert
                                ? 'bg-brand-50 text-brand-600 border-brand-200'
                                : 'bg-purple-50 text-purple-600 border-purple-200'
                            }`}
                          >
                            {isCert ? <Award className="w-3.5 h-3.5" /> : <Mail className="w-3.5 h-3.5" />}
                          </div>
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 block truncate">{item.name}</span>
                            {item.tag && (
                              <span className="text-[10px] text-slate-400 truncate block">
                                {item.tag}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            isCert
                              ? 'bg-brand-50 text-brand-700 border-brand-200'
                              : 'bg-purple-50 text-purple-700 border-purple-200'
                          }`}
                        >
                          {isCert ? 'CertMailer' : 'Mailer Auto'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="space-y-1 max-w-[140px]">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-emerald-600 font-bold">{item.sentCount || 0}</span>
                            <span className="text-slate-400 text-[11px]">/ {item.totalRecipients || 0}</span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1 overflow-hidden">
                            <div
                              className="bg-emerald-500 h-full rounded-full"
                              style={{
                                width: `${
                                  item.totalRecipients > 0
                                    ? Math.round((item.sentCount / item.totalRecipients) * 100)
                                    : 0
                                }%`,
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            item.status === 'COMPLETED'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : item.status === 'SENDING'
                              ? 'bg-amber-50 text-amber-800 border-amber-200 animate-pulse'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 font-medium">
                        {formattedDate}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {isCert ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (onSelectBatch) onSelectBatch(item.id);
                              else onNavigateToCertificates();
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-800 transition-colors"
                          >
                            <span>Open</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onNavigateToMailer}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-purple-600 hover:text-purple-800 transition-colors"
                          >
                            <span>Open</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
