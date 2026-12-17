import React, { useState, useEffect } from 'react';
import { authApi, batchApi } from './api';
import { useMobileView, MobileViewQuery } from './hooks/useMobileView';
import { ToastContainer, ToastMessage } from './components/Toast';
import { StepperNav, StepInfo } from './components/StepperNav';
import { Login } from './pages/Login';
import { Signup } from './pages/Signup';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { Dashboard } from './pages/Dashboard';
import { CombinedDashboard } from './pages/CombinedDashboard';
import { Settings } from './pages/Settings';

import { TemplateStep } from './pages/batch/TemplateStep';
import { NamePositionEditor } from './pages/batch/NamePositionEditor';
import { RecipientsStep } from './pages/batch/RecipientsStep';
import { PreviewStep } from './pages/batch/PreviewStep';
import { GenerateStep } from './pages/batch/GenerateStep';
import { EmailComposerStep } from './pages/batch/EmailComposerStep';
import { TestSendStep } from './pages/batch/TestSendStep';
import { ReviewStep } from './pages/batch/ReviewStep';
import { SendStep } from './pages/batch/SendStep';
import { ReportStep } from './pages/batch/ReportStep';
import { MailerSection } from '../../MailerAutomation/integration/MailerSection';

import {
  Award,
  LayoutDashboard,
  FolderKanban,
  Settings as SettingsIcon,
  LogOut,
  ChevronLeft,
  Calendar,
  Mail,
  TrendingUp,
  Smartphone,
  Tablet,
  Monitor,
} from 'lucide-react';

export function App() {
  const { viewQuery, setViewQuery, activeViewport } = useMobileView();
  const isForcedCompact = viewQuery === 'mobile-sm' || viewQuery === 'mobile' || viewQuery === 'phablet';
  const [user, setUser] = useState<any>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  // Initialize state from URL query tags
  const initialParams = new URLSearchParams(window.location.search);
  const initialTab = (initialParams.get('tab') as 'dashboard' | 'mailer' | 'combined' | 'batch' | 'settings') || 'dashboard';
  const initialBatchId = initialParams.get('batchId') || null;
  const initialStep = Math.max(1, Math.min(10, Number(initialParams.get('step')) || 1));
  const initialResetToken = initialParams.get('reset_token');
  const initialVerifyToken = initialParams.get('verify_token');

  const [authView, setAuthView] = useState<'login' | 'signup' | 'forgot' | 'reset'>(
    initialResetToken ? 'reset' : 'login'
  );
  const [resetToken, setResetToken] = useState<string>(initialResetToken || '');
  const [authConfig, setAuthConfig] = useState<{
    allowSignup: boolean;
    demoAccount?: { enabled: boolean; email?: string; password?: string; name?: string };
  }>({ allowSignup: true });

  const [activeTab, setActiveTab] = useState<'dashboard' | 'mailer' | 'combined' | 'batch' | 'settings'>(initialTab);
  const [activeBatchId, setActiveBatchId] = useState<string | null>(initialBatchId);
  const [currentBatch, setCurrentBatch] = useState<any>(null);
  const [currentStep, setCurrentStep] = useState<number>(initialStep);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = (type: 'success' | 'error' | 'info', title: string, message?: string) => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  const handleDismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  useEffect(() => {
    const verifyAndLoad = async () => {
      if (initialVerifyToken) {
        try {
          const res = await authApi.verifyEmail(initialVerifyToken);
          showToast('success', 'Email Verified', res.message);
        } catch (err: any) {
          showToast('error', 'Verification Failed', err.message);
        } finally {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      }
      try {
        const [meRes, cfgRes] = await Promise.allSettled([authApi.me(), authApi.getConfig()]);
        if (cfgRes.status === 'fulfilled' && cfgRes.value) {
          setAuthConfig(cfgRes.value);
        }
        if (meRes.status === 'fulfilled' && meRes.value?.user) {
          setUser(meRes.value.user);
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      } finally {
        setLoadingAuth(false);
      }
    };
    verifyAndLoad();
  }, []);

  const fetchCurrentBatch = async (batchId: string) => {
    try {
      const b = await batchApi.get(batchId);
      setCurrentBatch(b);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (activeBatchId) {
      fetchCurrentBatch(activeBatchId);
    }
  }, [activeBatchId]);

  // Synchronize state with URL query tags (preserving mobile view & sub-view query tags)
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search);
    params.set('tab', activeTab);
    if (viewQuery !== 'auto') {
      params.set('view', viewQuery);
    } else {
      params.delete('view');
    }
    if (activeBatchId && activeTab === 'batch') {
      params.set('batchId', activeBatchId);
      params.set('step', String(currentStep));
    } else {
      params.delete('batchId');
      params.delete('step');
    }
    if (activeTab !== 'settings') {
      params.delete('settingsTab');
    }
    if (activeTab !== 'combined') {
      params.delete('source');
    }
    if (activeTab !== 'mailer') {
      params.delete('campaignId');
    }
    const newRelativePathQuery = window.location.pathname + '?' + params.toString();
    window.history.replaceState(null, '', newRelativePathQuery);
  }, [activeTab, activeBatchId, currentStep, user, viewQuery]);

  const handleSelectBatch = (batchId: string) => {
    setActiveBatchId(batchId);
    setActiveTab('batch');
    setCurrentStep(1);
  };

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {}
    setUser(null);
    setActiveBatchId(null);
    setCurrentBatch(null);
    setActiveTab('dashboard');
    setAuthView('login');
    window.history.replaceState({}, document.title, window.location.pathname);
    showToast('info', 'Logged out');
  };

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-slate-500 gap-3">
        <div className="w-9 h-9 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-medium text-slate-400">Loading CertMailer...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        {authView === 'signup' && (
          <Signup
            allowSignup={authConfig.allowSignup}
            onSignupSuccess={setUser}
            onSwitchToLogin={() => setAuthView('login')}
            showToast={showToast}
          />
        )}
        {authView === 'forgot' && (
          <ForgotPassword
            onSwitchToLogin={() => setAuthView('login')}
            showToast={showToast}
          />
        )}
        {authView === 'reset' && resetToken && (
          <ResetPassword
            token={resetToken}
            onSuccessToLogin={() => {
              setResetToken('');
              window.history.replaceState({}, document.title, window.location.pathname);
              setAuthView('login');
            }}
            showToast={showToast}
          />
        )}
        {(authView === 'login' || (authView === 'reset' && !resetToken)) && (
          <Login
            allowSignup={authConfig.allowSignup}
            demoAccount={authConfig.demoAccount}
            onLoginSuccess={setUser}
            onSwitchToSignup={() => setAuthView('signup')}
            onSwitchToForgot={() => setAuthView('forgot')}
            showToast={showToast}
          />
        )}
        <ToastContainer toasts={toasts} onDismiss={handleDismissToast} />
      </>
    );
  }

  // Calculate 10-step stepper state based on real server preconditions
  const steps: StepInfo[] = [
    {
      number: 1,
      id: 'template',
      label: 'Template',
      completed: Boolean(currentBatch?.template),
      unlocked: true,
    },
    {
      number: 2,
      id: 'name-position',
      label: 'Name Position',
      completed: Boolean(currentBatch?.name_box),
      unlocked: Boolean(currentBatch?.template),
      lockReason: 'Upload a certificate template first',
    },
    {
      number: 3,
      id: 'recipients',
      label: 'Recipients',
      completed: Boolean(currentBatch?.summary?.total > 0),
      unlocked: Boolean(currentBatch?.name_box),
      lockReason: 'Configure name box position first',
    },
    {
      number: 4,
      id: 'preview',
      label: 'Preview',
      completed: Boolean(currentBatch?.summary?.total > 0),
      unlocked: Boolean(currentBatch?.summary?.total > 0),
      lockReason: 'Ingest recipient list first',
    },
    {
      number: 5,
      id: 'generate',
      label: 'Generate',
      completed: Boolean(currentBatch?.summary?.certsGenerated > 0),
      unlocked: Boolean(currentBatch?.summary?.total > 0),
      lockReason: 'Ingest recipient list first',
    },
    {
      number: 6,
      id: 'email',
      label: 'Email',
      completed: Boolean(currentBatch?.email_subject),
      unlocked: Boolean(currentBatch?.summary?.certsGenerated > 0),
      lockReason: 'Generate certificates first',
    },
    {
      number: 7,
      id: 'test',
      label: 'Test Send',
      completed: Boolean(currentBatch?.confirmed_at),
      unlocked: Boolean(currentBatch?.email_subject),
      lockReason: 'Configure email subject & body first',
    },
    {
      number: 8,
      id: 'review',
      label: 'Review',
      completed: Boolean(currentBatch?.confirmed_at),
      unlocked: Boolean(currentBatch?.confirmed_at),
      lockReason: 'Complete test send checklist first',
    },
    {
      number: 9,
      id: 'send',
      label: 'Send',
      completed: Boolean(currentBatch?.summary?.sent > 0),
      unlocked: Boolean(currentBatch?.confirmed_at),
      lockReason: 'Confirm test checklist first',
    },
    {
      number: 10,
      id: 'report',
      label: 'Report',
      completed: Boolean(currentBatch?.summary?.sent > 0),
      unlocked: Boolean(currentBatch?.summary?.total > 0),
      lockReason: 'No batch data available',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-100/70 text-slate-900 font-sans">
      <div className="viewport-frame min-h-screen bg-slate-50/80 flex flex-col">
      {/* Top Navbar */}
      <header className="h-14 sm:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3 sm:px-6 flex items-center justify-between gap-2 sticky top-0 z-40 shadow-xs">
        {/* Brand Logo & Name */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-brand-700 to-brand-500 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
            <Award className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="font-bold text-slate-900 text-sm sm:text-base leading-none tracking-tight truncate">CertMailer</h1>
              <span className="hidden xs:inline-block text-[10px] font-semibold bg-brand-50 text-brand-700 border border-brand-200 px-1.5 py-0.2 rounded-md">
                Workspace
              </span>
            </div>
            <span className="text-[11px] text-slate-400 font-medium hidden sm:inline-block">
              Certificate Automation &amp; Mailer
            </span>
          </div>
        </div>

        {/* Global Navigation Tabs (Tablet & Desktop) */}
        <nav className={`${isForcedCompact ? 'hidden' : 'hidden md:flex'} items-center gap-1 bg-slate-100/80 p-1 rounded-xl border border-slate-200/70`}>
          <button
            onClick={() => setActiveTab('combined')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'combined'
                ? 'bg-white text-brand-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 text-brand-600" />
            <span className="hidden lg:inline">Combined Analytics</span>
            <span className="lg:hidden">Analytics</span>
          </button>
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'dashboard'
                ? 'bg-white text-brand-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>Certificates</span>
          </button>
          <button
            onClick={() => setActiveTab('mailer')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'mailer'
                ? 'bg-white text-brand-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Mailer Automation</span>
            <span className="lg:hidden">Mailer</span>
          </button>
          {activeBatchId && (
            <button
              onClick={() => setActiveTab('batch')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                activeTab === 'batch'
                  ? 'bg-white text-brand-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Batch Workflow</span>
              <span className="lg:hidden">Batch</span>
            </button>
          )}
          <button
            onClick={() => setActiveTab('settings')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'settings'
                ? 'bg-white text-brand-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <SettingsIcon className="w-3.5 h-3.5" />
            <span>Settings</span>
          </button>
        </nav>

        {/* Viewport Query Tag Switcher & User Info */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {viewQuery !== 'auto' && (
            <button
              type="button"
              onClick={() => setViewQuery('auto')}
              className="px-2 py-1 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 text-[10px] font-bold flex items-center gap-1 transition-colors"
              title="Reset ?view query tag to auto responsive"
            >
              <Smartphone className="w-3 h-3" />
              <span>{viewQuery}</span>
              <span className="text-brand-400">×</span>
            </button>
          )}

          <div className="hidden xl:flex items-center gap-0.5 bg-slate-100/90 p-0.5 rounded-lg border border-slate-200/80" title="Switch ?view= mobile query tag">
            {(
              [
                { id: 'auto', label: 'Auto', Icon: Monitor },
                { id: 'mobile-sm', label: '360px', Icon: Smartphone },
                { id: 'mobile', label: '414px', Icon: Smartphone },
                { id: 'tablet', label: '768px', Icon: Tablet },
              ] as { id: MobileViewQuery; label: string; Icon: any }[]
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setViewQuery(id)}
                className={`px-1.5 py-1 rounded-md text-[10px] font-semibold flex items-center gap-1 transition-all ${
                  viewQuery === id
                    ? 'bg-white text-brand-700 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-brand-50 border border-brand-200 text-brand-700 font-bold text-xs flex items-center justify-center shrink-0">
              {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
            </div>
            <div className={`${isForcedCompact ? 'hidden' : 'hidden md:flex'} flex-col leading-tight`}>
              <span className="text-xs font-semibold text-slate-800 max-w-[120px] truncate">{user.name}</span>
              <span className="text-[10px] text-slate-400 max-w-[120px] truncate">{user.email}</span>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
            title="Log out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className={`flex-1 ${isForcedCompact ? 'pb-24' : 'pb-24 md:pb-16'} mobile-safe-main`}>
        {activeTab === 'combined' && (
          <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
            <CombinedDashboard
              user={user}
              onNavigateToCertificates={() => setActiveTab('dashboard')}
              onNavigateToMailer={() => setActiveTab('mailer')}
              onNavigateToSettings={() => setActiveTab('settings')}
              onSelectBatch={handleSelectBatch}
              showToast={showToast}
            />
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
            <Dashboard user={user} onSelectBatch={handleSelectBatch} onNavigateToMailer={() => setActiveTab('mailer')} showToast={showToast} />
          </div>
        )}

        {activeTab === 'mailer' && (
          <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
            <MailerSection
              userId={user.id}
              userName={user.name}
              showToast={showToast}
              onNavigateToSettings={() => setActiveTab('settings')}
              onNavigateToCombined={() => setActiveTab('combined')}
            />
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
            <Settings user={user} showToast={showToast} />
          </div>
        )}

        {activeTab === 'batch' && currentBatch && (
          <div>
            {/* Batch Context Banner */}
            <div className="bg-white border-b border-slate-200/60 px-4 sm:px-6 py-2 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setActiveTab('dashboard')}
                  className="flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-brand-600 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Dashboard</span>
                </button>
                <span className="text-slate-300">/</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-900 truncate max-w-[200px] sm:max-w-none">
                    {currentBatch.name}
                  </span>
                  {currentBatch.event_name && (
                    <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md font-medium">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      {currentBatch.event_name}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Stepper Navigation */}
            <StepperNav steps={steps} currentStep={currentStep} onSelectStep={setCurrentStep} />

            <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
              {currentStep === 1 && (
                <TemplateStep
                  batch={currentBatch}
                  onUpdate={() => fetchCurrentBatch(currentBatch.id)}
                  onNext={() => setCurrentStep(2)}
                  showToast={showToast}
                />
              )}
              {currentStep === 2 && (
                <NamePositionEditor
                  batch={currentBatch}
                  onUpdate={() => fetchCurrentBatch(currentBatch.id)}
                  onNext={() => setCurrentStep(3)}
                  showToast={showToast}
                />
              )}
              {currentStep === 3 && (
                <RecipientsStep
                  batch={currentBatch}
                  onUpdate={() => fetchCurrentBatch(currentBatch.id)}
                  onNext={() => setCurrentStep(4)}
                  showToast={showToast}
                />
              )}
              {currentStep === 4 && (
                <PreviewStep
                  batch={currentBatch}
                  onNext={() => setCurrentStep(5)}
                  showToast={showToast}
                />
              )}
              {currentStep === 5 && (
                <GenerateStep
                  batch={currentBatch}
                  onUpdate={() => fetchCurrentBatch(currentBatch.id)}
                  onNext={() => setCurrentStep(6)}
                  showToast={showToast}
                />
              )}
              {currentStep === 6 && (
                <EmailComposerStep
                  batch={currentBatch}
                  onUpdate={() => fetchCurrentBatch(currentBatch.id)}
                  onNext={() => setCurrentStep(7)}
                  showToast={showToast}
                />
              )}
              {currentStep === 7 && (
                <TestSendStep
                  batch={currentBatch}
                  onUpdate={() => fetchCurrentBatch(currentBatch.id)}
                  onNext={() => setCurrentStep(8)}
                  showToast={showToast}
                />
              )}
              {currentStep === 8 && (
                <ReviewStep
                  batch={currentBatch}
                  onNext={() => setCurrentStep(9)}
                  showToast={showToast}
                />
              )}
              {currentStep === 9 && (
                <SendStep
                  batch={currentBatch}
                  onUpdate={() => fetchCurrentBatch(currentBatch.id)}
                  onNext={() => setCurrentStep(10)}
                  showToast={showToast}
                />
              )}
              {currentStep === 10 && (
                <ReportStep batch={currentBatch} showToast={showToast} />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className={`${
          isForcedCompact ? 'flex' : 'flex md:hidden'
        } fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-1 pt-1.5 mobile-bottom-nav items-center justify-around shadow-[0_-4px_20px_-6px_rgba(15,23,42,0.08)]`}
      >
        <button
          onClick={() => setActiveTab('combined')}
          className={`flex-1 py-1 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'combined' ? 'text-brand-700 bg-brand-50/80' : 'text-slate-500'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Analytics</span>
        </button>
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex-1 py-1 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'dashboard' ? 'text-brand-700 bg-brand-50/80' : 'text-slate-500'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>Certs</span>
        </button>
        <button
          onClick={() => setActiveTab('mailer')}
          className={`flex-1 py-1 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'mailer' ? 'text-brand-700 bg-brand-50/80' : 'text-slate-500'
          }`}
        >
          <Mail className="w-4 h-4" />
          <span>Mailer</span>
        </button>
        {activeBatchId && (
          <button
            onClick={() => setActiveTab('batch')}
            className={`flex-1 py-1 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
              activeTab === 'batch' ? 'text-brand-700 bg-brand-50/80' : 'text-slate-500'
            }`}
          >
            <FolderKanban className="w-4 h-4" />
            <span>Batch</span>
          </button>
        )}
        <button
          onClick={() => setActiveTab('settings')}
          className={`flex-1 py-1 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
            activeTab === 'settings' ? 'text-brand-700 bg-brand-50/80' : 'text-slate-500'
          }`}
        >
          <SettingsIcon className="w-4 h-4" />
          <span>Settings</span>
        </button>
      </nav>

      <ToastContainer toasts={toasts} onDismiss={handleDismissToast} />
      </div>
    </div>
  );
}
