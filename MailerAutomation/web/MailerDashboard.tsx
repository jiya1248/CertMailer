import React, { useState, useEffect, useRef } from 'react';
import {
  Mail,
  Upload,
  UserCheck,
  Paperclip,
  Sparkles,
  Send,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  Settings2,
  ShieldCheck,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Clock,
  Calendar,
  ArrowRight,
  FolderKanban,
  Download,
  Eye,
  Check,
  Layers,
  AlertTriangle,
  Key,
  X,
  Lock,
  ExternalLink,
  Play,
  RefreshCw,
} from 'lucide-react';
import { ColumnMapper } from './components/ColumnMapper';
import { AttachmentUploader } from './components/AttachmentUploader';
import { EmailPersonalizer } from './components/EmailPersonalizer';
import { CampaignMonitor } from './components/CampaignMonitor';
import { AttachmentMeta, ParseResult, CampaignProgress } from './types';

export interface StoredCampaign {
  id: string;
  name: string;
  tag?: string;
  status: 'DRAFT' | 'SENDING' | 'COMPLETED' | 'FAILED' | 'PAUSED';
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  attachmentsCount: number;
  createdAt: string;
  lastSentAt?: string;

  // Complete Campaign Details
  fileName?: string;
  parseResult?: ParseResult | null;
  emailColumn?: string;
  nameColumn?: string;
  greetingPrefix?: string;
  attachments?: AttachmentMeta[];
  subject?: string;
  body?: string;
  testEmail?: string;
  senderName?: string;
  replyTo?: string;
  throttleDelay?: number;
  campaignProgress?: CampaignProgress | null;
}

interface MailerDashboardProps {
  userId?: string;
  userName?: string;
  showToast?: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
  onNavigateToSettings?: () => void;
  onNavigateToCombined?: () => void;
}

export const MailerDashboard: React.FC<MailerDashboardProps> = ({ userId, userName, showToast, onNavigateToSettings, onNavigateToCombined }) => {
  const storageKey = userId ? `certmailer_mailer_campaigns_${userId}` : 'certmailer_mailer_campaigns_guest';

  // Campaign List & View Mode
  const [campaigns, setCampaigns] = useState<StoredCampaign[]>(() => {
    try {
      localStorage.removeItem('certmailer_mailer_campaigns_v1');
      localStorage.removeItem('certmailer_mailer_campaigns_v2');
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((c) => Boolean(c && typeof c === 'object'));
        if (parsed && Array.isArray(parsed.campaigns)) return parsed.campaigns.filter((c: any) => Boolean(c && typeof c === 'object'));
      }
    } catch (e) {
      console.warn('Failed to parse saved campaigns:', e);
    }
    return [];
  });

  const safeCampaigns = Array.isArray(campaigns) ? campaigns.filter((c) => Boolean(c && typeof c === 'object')) : [];

  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(() => {
    return new URLSearchParams(window.location.search).get('campaignId') || null;
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'mailer') {
      if (activeCampaignId) {
        params.set('campaignId', activeCampaignId);
      } else {
        params.delete('campaignId');
      }
      const qs = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (qs ? `?${qs}` : ''));
    }
  }, [activeCampaignId]);

  // New Campaign Form
  const [newCampaignName, setNewCampaignName] = useState('');
  const [newCampaignTag, setNewCampaignTag] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Active Campaign Workspace State
  const [file, setFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [emailColumn, setEmailColumn] = useState<string>('');
  const [nameColumn, setNameColumn] = useState<string>('');
  const [greetingPrefix, setGreetingPrefix] = useState<string>('Dear');
  const [attachments, setAttachments] = useState<AttachmentMeta[]>([]);
  const [isUploadingAttachments, setIsUploadingAttachments] = useState(false);

  const [subject, setSubject] = useState<string>('Important Update for {{name}}');
  const [body, setBody] = useState<string>(
    '{{dear_name}}\n\nWe are delighted to reach out to you. Please find the attached document(s) for your review and reference.\n\nShould you have any questions, feel free to reply directly to this email.\n\nWarm regards,\nThe CertMailer Team'
  );

  const [testEmail, setTestEmail] = useState<string>('');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testSendResult, setTestSendResult] = useState<string | null>(null);
  const [senderName, setSenderName] = useState<string>('CertMailer Team');
  const [replyTo, setReplyTo] = useState<string>('');
  const [throttleDelay, setThrottleDelay] = useState<number>(100);

  const [isLaunching, setIsLaunching] = useState(false);
  const [campaignProgress, setCampaignProgress] = useState<CampaignProgress | null>(null);
  const pollingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Email Sender Account (Directly from CertMailer settings)
  const [emailAccount, setEmailAccount] = useState<any>(null);

  const fetchEmailAccount = async () => {
    try {
      const res = await fetch('/api/settings/email-account', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setEmailAccount(data);
        if (data?.from_name) setSenderName(data.from_name);
        if (data?.reply_to) setReplyTo(data.reply_to);
      }
    } catch (e) {
      console.error('Error fetching email account:', e);
    }
  };

  useEffect(() => {
    fetchEmailAccount();
  }, []);

  const prevUserIdRef = useRef(userId);

  // Sync campaigns with backend server store & per-user localStorage
  useEffect(() => {
    setCampaigns([]);
    if (prevUserIdRef.current !== userId) {
      setActiveCampaignId(null);
      prevUserIdRef.current = userId;
    }
    fetch('/api/mailer/campaigns', { credentials: 'include' })
      .then((res) => res.json())
      .then((data) => {
        if (data?.campaigns && Array.isArray(data.campaigns)) {
          setCampaigns(data.campaigns.filter((c: any) => Boolean(c && typeof c === 'object')));
        }
      })
      .catch(() => {});
  }, [userId]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(safeCampaigns));
    } catch {}

    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(async () => {
      try {
        await fetch('/api/mailer/campaigns', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ campaigns: safeCampaigns }),
        });
      } catch {}
    }, 400);
  }, [campaigns, storageKey]);

  const notify = (type: 'success' | 'error' | 'info', title: string, msg?: string) => {
    if (showToast) {
      showToast(type, title, msg);
    } else {
      alert(`${title}: ${msg || ''}`);
    }
  };

  // Helper to persist updates to the currently active campaign
  const updateCurrentCampaign = (patch: Partial<StoredCampaign>) => {
    if (!activeCampaignId) return;
    setCampaigns((prevList) => {
      const safeList = Array.isArray(prevList) ? prevList : [];
      return safeList.map((c) => (c?.id === activeCampaignId ? { ...c, ...patch } : c));
    });
  };

  // Metrics Calculation (100% null-safe)
  const totalContacts = safeCampaigns.reduce((acc, c) => acc + (Number(c?.totalRecipients) || 0), 0);
  const totalSent = safeCampaigns.reduce((acc, c) => acc + (Number(c?.sentCount) || 0), 0);
  const totalFailed = safeCampaigns.reduce((acc, c) => acc + (Number(c?.failedCount) || 0), 0);
  const totalAttachments = safeCampaigns.reduce((acc, c) => acc + (Number(c?.attachmentsCount) || 0), 0);
  const totalCampaigns = safeCampaigns.length;
  const activeCampaign = safeCampaigns.find((c) => c?.id === activeCampaignId);

  // Restore and open an existing campaign with ALL its saved details
  const handleOpenCampaign = (camp: StoredCampaign) => {
    setActiveCampaignId(camp.id);
    setFile(camp.fileName ? ({ name: camp.fileName, size: 0 } as any) : null);
    setParseResult(camp.parseResult || null);
    setEmailColumn(camp.emailColumn || camp.parseResult?.suggestedEmailColumn || '');
    setNameColumn(camp.nameColumn || camp.parseResult?.suggestedNameColumn || '');
    setGreetingPrefix(camp.greetingPrefix || 'Dear');
    setAttachments(camp.attachments || []);
    setSubject(camp.subject || `Update regarding ${camp.name} for {{name}}`);
    setBody(
      camp.body ||
        '{{dear_name}}\n\nWe are delighted to reach out to you. Please find the attached document(s) for your review and reference.\n\nShould you have any questions, feel free to reply directly to this email.\n\nWarm regards,\nThe CertMailer Team'
    );
    setTestEmail(camp.testEmail || '');
    if (camp.senderName) setSenderName(camp.senderName);
    if (camp.replyTo) setReplyTo(camp.replyTo);
    if (camp.throttleDelay) setThrottleDelay(camp.throttleDelay);
    setCampaignProgress(camp.campaignProgress || null);

    // If campaign is not completed, check live worker status from server
    if (camp.status === 'SENDING' || (camp.sentCount > 0 && camp.sentCount < camp.totalRecipients)) {
      fetch(`/api/mailer/campaign/${camp.id}/status`, { credentials: 'include' })
        .then((r) => r.json())
        .then((data) => {
          if (data && data.state) {
            setCampaignProgress(data.state);
            if (data.isLiveActive) {
              startPollingProgress(camp.id);
            }
          }
        })
        .catch(() => {});
    }

    notify('info', 'Campaign Opened', `Restored all saved details for "${camp.name}"`);
  };

  // Handle Create New Campaign
  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCampaignName.trim()) return;

    setIsCreating(true);
    const id = 'camp_' + Date.now();
    const defaultSubject = `Update regarding ${newCampaignName.trim()} for {{name}}`;
    const defaultBody =
      '{{dear_name}}\n\nWe are delighted to reach out to you. Please find the attached document(s) for your review and reference.\n\nShould you have any questions, feel free to reply directly to this email.\n\nWarm regards,\nThe CertMailer Team';

    const created: StoredCampaign = {
      id,
      name: newCampaignName.trim(),
      tag: newCampaignTag.trim() || undefined,
      status: 'DRAFT',
      totalRecipients: 0,
      sentCount: 0,
      failedCount: 0,
      attachmentsCount: 0,
      createdAt: new Date().toISOString(),
      fileName: '',
      parseResult: null,
      emailColumn: '',
      nameColumn: '',
      greetingPrefix: 'Dear',
      attachments: [],
      subject: defaultSubject,
      body: defaultBody,
      throttleDelay: 100,
      campaignProgress: null,
    };

    setCampaigns((prev) => [created, ...prev]);
    setNewCampaignName('');
    setNewCampaignTag('');
    setIsCreating(false);

    // Reset workspace state for new campaign
    setFile(null);
    setParseResult(null);
    setEmailColumn('');
    setNameColumn('');
    setGreetingPrefix('Dear');
    setAttachments([]);
    setCampaignProgress(null);
    setSubject(defaultSubject);
    setBody(defaultBody);

    setActiveCampaignId(id);
    notify('success', 'Campaign Created', `Opened workspace for "${created.name}"`);
  };

  const handleDeleteCampaign = (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete campaign "${name}"?`)) return;
    setCampaigns((prev) => prev.filter((c) => c.id !== id));
    fetch(`/api/mailer/campaigns/${id}`, { method: 'DELETE', credentials: 'include' }).catch(() => {});
    if (activeCampaignId === id) setActiveCampaignId(null);
    notify('info', 'Campaign Deleted', `"${name}" removed from history.`);
  };

  // Upload and parse recipient file (CSV / Excel)
  const handleUploadFile = async (selectedFile: File) => {
    setFile(selectedFile);
    setIsParsing(true);
    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const res = await fetch('/api/mailer/upload-data', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to parse file');

      setParseResult(data);
      const emailCol = data.suggestedEmailColumn || '';
      const nameCol = data.suggestedNameColumn || '';
      if (emailCol) setEmailColumn(emailCol);
      if (nameCol) setNameColumn(nameCol);

      // Persist full file data to active campaign
      if (activeCampaignId) {
        updateCurrentCampaign({
          totalRecipients: data.totalRows,
          fileName: selectedFile.name,
          parseResult: data,
          emailColumn: emailCol || emailColumn,
          nameColumn: nameCol || nameColumn,
        });
      }

      notify('success', 'Recipient File Loaded', `${data.totalRows} contacts successfully imported.`);
    } catch (err: any) {
      notify('error', 'Upload Failed', err.message);
    } finally {
      setIsParsing(false);
    }
  };

  // Upload attachments of ANY type
  const handleAddAttachments = async (filesToAdd: File[]) => {
    setIsUploadingAttachments(true);
    const formData = new FormData();
    filesToAdd.forEach((f) => formData.append('attachments', f));

    try {
      const res = await fetch('/api/mailer/upload-attachments', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to upload attachments');

      setAttachments((prev) => {
        const updated = [...prev, ...data.attachments];
        if (activeCampaignId) {
          updateCurrentCampaign({
            attachments: updated,
            attachmentsCount: updated.length,
          });
        }
        return updated;
      });

      notify('success', 'Attachments Added', `${data.attachments.length} file(s) attached successfully.`);
    } catch (err: any) {
      notify('error', 'Attachment Failed', err.message);
    } finally {
      setIsUploadingAttachments(false);
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => {
      const updated = prev.filter((a) => a.id !== id);
      if (activeCampaignId) {
        updateCurrentCampaign({
          attachments: updated,
          attachmentsCount: updated.length,
        });
      }
      return updated;
    });
  };

  // Test Email
  const handleSendTestEmail = async () => {
    if (!testEmail || !testEmail.includes('@')) {
      notify('error', 'Invalid Test Email', 'Please enter a valid email address to receive the test message.');
      return;
    }

    setIsSendingTest(true);
    setTestSendResult(null);

    try {
      const res = await fetch('/api/mailer/test-send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          testRecipientEmail: testEmail,
          sender: { fromName: senderName, replyTo: replyTo || undefined },
          subjectTemplate: subject,
          bodyTemplate: body,
          greetingPrefix,
          sampleName: parseResult?.sampleRows[0]?.[nameColumn] || 'John Doe',
          attachments,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Test email failed');

      setTestSendResult(`Test sent successfully to ${testEmail}`);
      notify('success', 'Test Email Sent', `Verification message delivered to ${testEmail}`);
      if (activeCampaignId) {
        updateCurrentCampaign({ testEmail });
      }
    } catch (err: any) {
      notify('error', 'Test Send Error', err.message);
    } finally {
      setIsSendingTest(false);
    }
  };

  // Start Bulk Campaign
  const handleStartCampaign = async () => {
    if (!parseResult || parseResult.allRows.length === 0) {
      notify('error', 'Missing Data', 'Please upload a recipient spreadsheet first.');
      return;
    }
    if (!emailColumn) {
      notify('error', 'Missing Column', 'Please select which column contains recipient email addresses.');
      return;
    }
    if (!nameColumn) {
      notify('error', 'Missing Column', 'Please select which column contains recipient names.');
      return;
    }

    setIsLaunching(true);
    try {
      const res = await fetch('/api/mailer/start-campaign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          campaignId: activeCampaignId,
          recipients: parseResult.allRows,
          emailColumn,
          nameColumn,
          greetingPrefix,
          subjectTemplate: subject,
          bodyTemplate: body,
          attachments,
          delayMs: throttleDelay,
          skipAlreadySent: false,
          sender: { fromName: senderName, replyTo: replyTo || undefined },
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start campaign');

      setCampaignProgress(data.state);

      if (activeCampaignId) {
        updateCurrentCampaign({
          status: 'SENDING',
          totalRecipients: data.state.total,
          sentCount: data.state.sent,
          failedCount: data.state.failed,
          lastSentAt: new Date().toISOString(),
          campaignProgress: data.state,
        });
      }

      notify('success', 'Campaign Launched', `Dispatching to ${data.state.total} recipients.`);
      startPollingProgress(data.campaignId || activeCampaignId);
    } catch (err: any) {
      notify('error', 'Launch Failed', err.message);
    } finally {
      setIsLaunching(false);
    }
  };

  // Resume only pending (unsent) recipients for a campaign
  const handleResumeCampaign = async (targetCamp?: StoredCampaign) => {
    const campToResume = targetCamp || safeCampaigns.find((c) => c.id === activeCampaignId);
    if (!campToResume) return;

    if (targetCamp && targetCamp.id !== activeCampaignId) {
      handleOpenCampaign(targetCamp);
    }

    setIsLaunching(true);
    try {
      const res = await fetch(`/api/mailer/campaign/${campToResume.id}/resume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to resume campaign');

      setCampaignProgress(data.state);
      updateCurrentCampaign({
        status: 'SENDING',
        totalRecipients: data.state.total,
        sentCount: data.state.sent,
        failedCount: data.state.failed,
        lastSentAt: new Date().toISOString(),
        campaignProgress: data.state,
      });

      notify('success', 'Campaign Resumed', data.message || `Dispatching remaining pending recipients...`);
      startPollingProgress(campToResume.id);
    } catch (err: any) {
      notify('error', 'Resume Failed', err.message);
    } finally {
      setIsLaunching(false);
    }
  };

  // Poll progress
  const startPollingProgress = (id: string) => {
    if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);

    pollingTimerRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/mailer/campaign/${id}/status`, { credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          setCampaignProgress(data.state);

          if (activeCampaignId) {
            updateCurrentCampaign({
              sentCount: data.state.sent,
              failedCount: data.state.failed,
              campaignProgress: data.state,
              status:
                data.state.status === 'completed'
                  ? 'COMPLETED'
                  : data.state.status === 'failed'
                  ? 'FAILED'
                  : data.state.status === 'paused'
                  ? 'PAUSED'
                  : 'SENDING',
            });
          }

          if (['completed', 'failed', 'cancelled'].includes(data.state.status)) {
            if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
          }
        }
      } catch (err) {
        console.error('Polling error:', err);
      }
    }, 1200);
  };

  useEffect(() => {
    return () => {
      if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
    };
  }, []);

  const handlePause = async () => {
    const id = campaignProgress?.id || activeCampaignId;
    if (!id) return;
    await fetch(`/api/mailer/campaign/${id}/pause`, { method: 'POST', credentials: 'include' });
  };

  const handleResume = async () => {
    await handleResumeCampaign();
  };

  const handleCancel = async () => {
    const id = campaignProgress?.id || activeCampaignId;
    if (!id) return;
    if (confirm('Are you sure you want to stop this email campaign?')) {
      await fetch(`/api/mailer/campaign/${id}/cancel`, { method: 'POST', credentials: 'include' });
    }
  };

  const handleExportCsv = () => {
    if (!campaignProgress) return;
    window.open(`/api/mailer/campaign/${campaignProgress.id}/export`, '_blank');
  };

  const renderConnectorBanner = () => {
    if (emailAccount?.is_verified) {
      return (
        <div className="bg-emerald-50/80 border border-emerald-200/90 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-900">
                  Shared Connector: {emailAccount.from_email}
                </span>
                <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
                  Verified in CertMailer Settings
                </span>
                <span className="text-[10px] font-medium text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-full">
                  {emailAccount.provider === 'gmail_oauth' ? 'Google OAuth2' : 'Gmail SMTP'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Display Name: <strong>{emailAccount.from_name || 'CertMailer Team'}</strong> • Quota: <strong className="text-slate-900">{emailAccount.sent_today || 0} / {emailAccount.daily_quota || 450}</strong> sent today ({Math.max(0, (emailAccount.daily_quota || 450) - (emailAccount.sent_today || 0))} remaining)
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => (onNavigateToCombined ? onNavigateToCombined() : (window.location.href = '/?tab=combined'))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:text-brand-600 hover:border-brand-300 hover:bg-slate-50 transition-all shadow-2xs"
            >
              <span>Combined Analytics</span>
              <ArrowRight className="w-3 h-3 text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => (onNavigateToSettings ? onNavigateToSettings() : (window.location.href = '/?tab=settings'))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:text-brand-600 hover:border-brand-300 hover:bg-slate-50 transition-all shadow-2xs"
            >
              <Settings2 className="w-3.5 h-3.5 text-slate-500" />
              <span>Settings</span>
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="bg-amber-50/90 border border-amber-200/90 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <strong className="text-xs font-bold text-amber-950">Email Sender Not Connected</strong>
              <span className="text-[10px] font-semibold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full border border-amber-200">
                Action Required
              </span>
            </div>
            <p className="text-[11px] text-amber-800 mt-0.5">
              CertMailer and Mailer Automation share the exact same email connector configured in CertMailer Settings. Please connect your Gmail or SMTP App Password in Settings.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => (onNavigateToSettings ? onNavigateToSettings() : (window.location.href = '/?tab=settings'))}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-xs transition-all shrink-0"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span>Open Settings to Connect Email</span>
          <ArrowRight className="w-3 h-3 text-amber-200" />
        </button>
      </div>
    );
  };

  // Filtered campaigns for history table
  const filteredCampaigns = safeCampaigns.filter((c) => {
    if (!c) return false;
    const q = searchQuery.trim().toLowerCase();
    const nameStr = String(c.name || '').toLowerCase();
    const tagStr = String(c.tag || '').toLowerCase();
    const matchesSearch = !q || nameStr.includes(q) || tagStr.includes(q);
    const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredCampaigns.length / pageSize));
  const paginatedCampaigns = filteredCampaigns.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // ==========================================
  // VIEW: IF A CAMPAIGN WORKSPACE IS OPEN
  // ==========================================
  if (activeCampaignId && activeCampaign) {
    return (
      <div className="space-y-6 sm:space-y-8 animate-fadeIn max-w-7xl mx-auto pb-16">
        {/* Campaign Workspace Header / Breadcrumb */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              onClick={() => setActiveCampaignId(null)}
              className="p-2 rounded-xl border border-slate-200/80 bg-slate-50 hover:bg-slate-100 text-slate-600 transition-colors flex items-center gap-1.5 text-xs font-semibold self-start sm:self-auto shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back to Mailer Dashboard</span>
            </button>
            <div className="hidden sm:block h-6 w-px bg-slate-200 shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">{activeCampaign.name}</h2>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                    activeCampaign.status === 'COMPLETED'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : activeCampaign.status === 'SENDING'
                      ? 'bg-blue-50 text-blue-700 border border-blue-200 animate-pulse'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  {activeCampaign.status}
                </span>
                <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100 flex items-center gap-1">
                  <Check className="w-3 h-3" /> Auto-saved
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeCampaign.tag ? `Tag: ${activeCampaign.tag} • ` : ''}Configure recipients, attachments, personalization, and dispatch.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setActiveCampaignId(null)}
              className="w-full sm:w-auto px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Save &amp; Exit to Dashboard
            </button>
          </div>
        </div>

        {/* Unified Email Connector Banner (CertMailer Settings) */}
        {renderConnectorBanner()}

        {/* 1. Recipient File Upload */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Upload className="w-5 h-5 text-brand-600" />
                1. Ingest Recipient Spreadsheet
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload a CSV or Excel file containing recipient names, emails, and any custom variable columns.
              </p>
            </div>
            {parseResult && (
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200/60 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> {parseResult.totalRows} Contacts Imported
              </span>
            )}
          </div>

          <label className="border-2 border-dashed border-slate-200 hover:border-brand-500 rounded-2xl p-6 text-center bg-slate-50/50 hover:bg-brand-50/20 cursor-pointer transition-all flex flex-col items-center justify-center gap-2 group">
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  handleUploadFile(e.target.files[0]);
                }
              }}
            />
            <div className="w-10 h-10 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-800">
                {file ? file.name : 'Select CSV or Excel (.xlsx, .xls) file'}
              </span>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Supports column headers for Name, Email, Organization, etc.
              </p>
            </div>
            {isParsing && (
              <span className="text-xs font-semibold text-brand-600 animate-pulse">
                Parsing spreadsheet...
              </span>
            )}
          </label>
        </div>

        {/* 2. Column Mapping (Email & Name selection) */}
        {parseResult && (
          <ColumnMapper
            columns={parseResult.columns}
            emailColumn={emailColumn}
            nameColumn={nameColumn}
            greetingPrefix={greetingPrefix}
            onChangeEmailColumn={(col) => {
              setEmailColumn(col);
              updateCurrentCampaign({ emailColumn: col });
            }}
            onChangeNameColumn={(col) => {
              setNameColumn(col);
              updateCurrentCampaign({ nameColumn: col });
            }}
            onChangeGreetingPrefix={(pref) => {
              setGreetingPrefix(pref);
              updateCurrentCampaign({ greetingPrefix: pref });
            }}
            sampleRows={parseResult.sampleRows}
            totalRecipients={parseResult.totalRows}
          />
        )}

        {/* 3. Attach Any File */}
        <AttachmentUploader
          attachments={attachments}
          onAddAttachments={handleAddAttachments}
          onRemoveAttachment={handleRemoveAttachment}
          isUploading={isUploadingAttachments}
        />

        {/* 4. Email Personalization & Live Preview */}
        <EmailPersonalizer
          subject={subject}
          body={body}
          greetingPrefix={greetingPrefix}
          emailColumn={emailColumn}
          nameColumn={nameColumn}
          availableColumns={parseResult ? parseResult.columns : []}
          sampleRows={parseResult ? parseResult.sampleRows : []}
          attachments={attachments}
          onChangeSubject={(val) => {
            setSubject(val);
            updateCurrentCampaign({ subject: val });
          }}
          onChangeBody={(val) => {
            setBody(val);
            updateCurrentCampaign({ body: val });
          }}
        />

        {/* 5. Pre-flight Test Send & Launch Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Test Send */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Send className="w-4 h-4 text-brand-600" />
                Pre-flight Test Send
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Verify greetings and file attachments with a test email.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Your Test Email Address</label>
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => {
                    setTestEmail(e.target.value);
                    updateCurrentCampaign({ testEmail: e.target.value });
                  }}
                  placeholder="you@company.com"
                  className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <button
                type="button"
                disabled={isSendingTest || !testEmail}
                onClick={handleSendTestEmail}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-50 transition-all shadow-xs"
              >
                {isSendingTest ? 'Sending Test...' : 'Send Single Test Email'}
              </button>

              {testSendResult && (
                <p className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {testSendResult}
                </p>
              )}
            </div>
          </div>

          {/* Settings & Anti-Spam */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-brand-600" />
                Sender & Anti-Spam Delays
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Configure sender display and sending speed.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">From Name</label>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => {
                    setSenderName(e.target.value);
                    updateCurrentCampaign({ senderName: e.target.value });
                  }}
                  className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Reply-To (Optional)</label>
                <input
                  type="email"
                  value={replyTo}
                  onChange={(e) => {
                    setReplyTo(e.target.value);
                    updateCurrentCampaign({ replyTo: e.target.value });
                  }}
                  placeholder="replies@example.com"
                  className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Anti-Spam Dispatch Speed</label>
                <select
                  value={throttleDelay}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setThrottleDelay(val);
                    updateCurrentCampaign({ throttleDelay: val });
                  }}
                  className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800"
                >
                  <option value={50}>Turbo (Instant - 50ms delay)</option>
                  <option value={100}>Super Fast (100ms delay)</option>
                  <option value={300}>Fast (300ms delay)</option>
                  <option value={800}>Standard (800ms delay)</option>
                  <option value={1500}>Safe (1.5s delay)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Launch Campaign */}
          <div className="bg-gradient-to-br from-slate-900 to-brand-950 text-white rounded-2xl p-6 shadow-md flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-brand-300 uppercase tracking-wider mb-1">
                <ShieldCheck className="w-4 h-4 text-emerald-400" /> Pre-Flight Summary
              </div>
              <h3 className="text-lg font-bold text-white">Ready to Dispatch</h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <span className={parseResult ? 'text-emerald-400' : 'text-slate-500'}>●</span>
                  Spreadsheet: {parseResult ? `${parseResult.totalRows} contacts loaded` : 'Not uploaded'}
                </li>
                <li className="flex items-center gap-2">
                  <span className={emailColumn && nameColumn ? 'text-emerald-400' : 'text-slate-500'}>●</span>
                  Columns: {emailColumn && nameColumn ? 'Email & Name mapped' : 'Pending selection'}
                </li>
                <li className="flex items-center gap-2">
                  <span className={attachments.length > 0 ? 'text-emerald-400' : 'text-slate-400'}>●</span>
                  Attachments: {attachments.length} file(s) attached
                </li>
              </ul>
            </div>

            {parseResult && (activeCampaign?.sentCount || 0) > 0 && (activeCampaign?.sentCount || 0) < (activeCampaign?.totalRecipients || 0) ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={!parseResult || !emailColumn || !nameColumn || isLaunching}
                  onClick={() => handleResumeCampaign()}
                  className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg disabled:opacity-40 transition-all hover:scale-[1.01] active:scale-95"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {isLaunching
                    ? 'Resuming Campaign...'
                    : `Resume Sending (${Math.max(0, (activeCampaign?.totalRecipients || 0) - (activeCampaign?.sentCount || 0))} Pending)`}
                </button>
                <button
                  type="button"
                  disabled={!parseResult || !emailColumn || !nameColumn || isLaunching}
                  onClick={() => {
                    if (window.confirm('Are you sure you want to restart sending from the very beginning? Recipients who already received it will be re-sent.')) {
                      handleStartCampaign();
                    }
                  }}
                  className="w-full py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Restart Full Campaign (From Beginning)
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!parseResult || !emailColumn || !nameColumn || isLaunching}
                onClick={handleStartCampaign}
                className="w-full py-3.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg disabled:opacity-40 transition-all hover:scale-[1.02] active:scale-95"
              >
                <Send className="w-4 h-4" />
                {isLaunching ? 'Starting Campaign...' : `Launch Bulk Campaign (${parseResult?.totalRows || 0})`}
              </button>
            )}
          </div>
        </div>

        {/* 6. Active Campaign Monitor */}
        {campaignProgress && (
          <CampaignMonitor
            progress={campaignProgress}
            onPause={handlePause}
            onResume={handleResume}
            onCancel={handleCancel}
            onExportCsv={handleExportCsv}
          />
        )}
      </div>
    );
  }

  // ==========================================
  // VIEW: MAIN MAILER AUTOMATION DASHBOARD
  // ==========================================
  return (
    <div className="space-y-6 sm:space-y-8 animate-fadeIn max-w-7xl mx-auto pb-16">
      {/* Shared Email Sender Connection Status Banner */}
      {renderConnectorBanner()}

      {/* 1. Metrics Row (Same layout as Certificate Mailer) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 mobile-metric-grid">
        {/* Total Recipients */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Recipients</span>
            <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center border border-brand-100">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {totalContacts}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">Across all campaigns</span>
          </div>
        </div>

        {/* Emails Sent */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Delivered</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 tracking-tight">
              {totalSent}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">Sent successfully</span>
          </div>
        </div>

        {/* Total Campaigns */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Campaigns</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100">
              <Mail className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-indigo-600 tracking-tight">
              {totalCampaigns}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">Email pipelines</span>
          </div>
        </div>

        {/* Files Attached */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Attachments</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100">
              <Paperclip className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-600 tracking-tight">
              {totalAttachments}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">Files bundled</span>
          </div>
        </div>

        {/* Failures */}
        <div className="clean-card p-4 sm:p-5 flex flex-col justify-between col-span-2 lg:col-span-1 mobile-metric-span-2 mobile-metric-span-reset">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Failures</span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-rose-600 tracking-tight">
              {totalFailed}
            </div>
            <span className="text-[11px] text-slate-400 font-medium">Delivery issues</span>
          </div>
        </div>
      </div>

      {/* 2. Create New Mailer Campaign Card */}
      <div className="clean-card p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center border border-brand-100">
            <Plus className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Create New Mailer Campaign</h3>
            <p className="text-xs text-slate-500">
              Initiate an automated email dispatch with custom file attachments and dynamic name personalization
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateCampaign} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Campaign Name</label>
            <input
              type="text"
              required
              placeholder="e.g. Workshop Materials & Assignment Deck"
              value={newCampaignName}
              onChange={(e) => setNewCampaignName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500 bg-slate-50/50"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Category / Tag (Optional)</label>
            <input
              type="text"
              placeholder="e.g. Student Outreach, Project Handover"
              value={newCampaignTag}
              onChange={(e) => setNewCampaignTag(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500 bg-slate-50/50"
            />
          </div>
          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={isCreating || !newCampaignName.trim()}
              className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>Create Campaign</span>
            </button>
          </div>
        </form>
      </div>

      {/* 3. Campaign History Table (Mirroring Certificate Batches History) */}
      <div className="clean-card overflow-hidden">
        {/* Table Header Controls */}
        <div className="p-4 sm:p-5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Email Campaigns History ({filteredCampaigns.length})
              </h3>
              <p className="text-[11px] text-slate-500">Manage and track your automated email pipelines</p>
            </div>
          </div>

          <div className="flex flex-col xs:flex-row xs:flex-wrap items-stretch xs:items-center gap-2 w-full sm:w-auto">
            {/* Search Input */}
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search campaigns..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 w-full sm:w-56"
              />
            </div>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-medium bg-slate-50/50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500 w-full xs:w-auto"
            >
              <option value="ALL">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SENDING">Sending</option>
              <option value="COMPLETED">Completed</option>
              <option value="FAILED">Failed</option>
            </select>
          </div>
        </div>

        {/* Table Content */}
        {paginatedCampaigns.length === 0 ? (
          <div className="py-16 text-center text-slate-400 space-y-2">
            <Mail className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-xs font-semibold text-slate-700">No email campaigns created yet</p>
            <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
              Use the form above to create your first automated mail campaign.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs responsive-table">
              <thead className="bg-slate-50/80 text-slate-600 font-semibold border-b border-slate-200/80">
                <tr>
                  <th className="px-5 py-3.5 uppercase tracking-wider text-[11px]">Campaign Name</th>
                  <th className="px-5 py-3.5 uppercase tracking-wider text-[11px]">Status</th>
                  <th className="px-5 py-3.5 uppercase tracking-wider text-[11px]">Recipients & Attachments</th>
                  <th className="px-5 py-3.5 uppercase tracking-wider text-[11px]">Created Date</th>
                  <th className="px-5 py-3.5 uppercase tracking-wider text-[11px] text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 bg-white">
                {paginatedCampaigns.map((camp) => (
                  <tr key={camp.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 border border-indigo-100">
                          <Mail className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-bold text-slate-900 block">{camp.name}</span>
                          {camp.tag && (
                            <span className="text-[10px] text-slate-500 font-medium inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-slate-400" /> {camp.tag}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                          camp.status === 'COMPLETED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : camp.status === 'SENDING'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200 animate-pulse'
                            : camp.status === 'FAILED'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {camp.status}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <div className="space-y-0.5">
                        <span className="font-medium text-slate-800">
                          {(camp.totalRecipients || 0) > 0 ? (
                            <>
                              <strong className="text-emerald-600">{camp.sentCount || 0}</strong> / {camp.totalRecipients} sent
                            </>
                          ) : (
                            <span className="text-slate-400">0 recipients</span>
                          )}
                        </span>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Paperclip className="w-3 h-3 text-slate-400" />
                          <span>{camp.attachmentsCount || 0} attached files</span>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4 text-slate-500 font-medium text-[11px]">
                      {camp.createdAt ? new Date(camp.createdAt).toLocaleDateString() : 'Recently'}
                    </td>

                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {(camp.sentCount || 0) < (camp.totalRecipients || 0) && (camp.sentCount || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => handleResumeCampaign(camp)}
                            className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs flex items-center gap-1 transition-colors shadow-2xs"
                            title={`Resume sending ${camp.totalRecipients - camp.sentCount} pending emails`}
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Resume ({camp.totalRecipients - camp.sentCount})</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenCampaign(camp)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-brand-700 font-semibold text-xs flex items-center gap-1 transition-colors shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Open</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCampaign(camp.id, camp.name || 'Campaign')}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          title="Delete Campaign"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
            <span>
              Page {currentPage} of {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
