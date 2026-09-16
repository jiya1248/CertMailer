import React, { useState, useEffect } from 'react';
import { authApi, batchApi } from './api';
import { ToastContainer, ToastMessage } from './components/Toast';
import { StepperNav, StepInfo } from './components/StepperNav';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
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

import {
  Award,
  LayoutDashboard,
  FolderKanban,
  Settings as SettingsIcon,
  LogOut,
  Plus,
  ChevronRight,
} from 'lucide-react';

export function App() {
  const [user, setUser] = useState<any>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'batch' | 'settings'>('dashboard');

  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [currentBatch, setCurrentBatch] = useState<any>(null);
  const [currentStep, setCurrentStep] = useState(1);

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
    authApi
      .me()
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setLoadingAuth(false));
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

  const handleSelectBatch = (batchId: string) => {
    setActiveBatchId(batchId);
    setActiveTab('batch');
    setCurrentStep(1);
  };

  const handleLogout = async () => {
    await authApi.logout();
    setUser(null);
    showToast('info', 'Logged out');
  };

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-500">
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Login onLoginSuccess={setUser} showToast={showToast} />;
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
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      {/* Top Navbar */}
      <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-40 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center font-bold shadow-lg shadow-brand-600/30">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-slate-900 text-base leading-none">CertMailer</h1>
            <span className="text-[10px] text-slate-500 font-mono">Reusable Certificate Generator</span>
          </div>
        </div>

        {/* Global Navigation Tabs */}
        <nav className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              activeTab === 'dashboard' ? 'bg-brand-600 text-white shadow' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            <span>Dashboard</span>
          </button>
          {activeBatchId && (
            <button
              onClick={() => setActiveTab('batch')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTab === 'batch' ? 'bg-brand-600 text-white shadow' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5" />
              <span>Batch Workflow</span>
            </button>
          )}
          <button
            onClick={() => setActiveTab('settings')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              activeTab === 'settings' ? 'bg-brand-600 text-white shadow' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SettingsIcon className="w-3.5 h-3.5" />
            <span>Settings</span>
          </button>
        </nav>

        {/* User Info & Logout */}
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-slate-700 hidden sm:inline">{user.name}</span>
          <button
            onClick={handleLogout}
            className="p-2 text-slate-500 hover:text-rose-600 hover:bg-slate-100 rounded-lg transition-colors"
            title="Log out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 pb-12">
        {activeTab === 'dashboard' && (
          <div className="p-6">
            <Dashboard onSelectBatch={handleSelectBatch} showToast={showToast} />
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="p-6">
            <Settings showToast={showToast} />
          </div>
        )}

        {activeTab === 'batch' && currentBatch && (
          <div>
            {/* Stepper Navigation */}
            <StepperNav steps={steps} currentStep={currentStep} onSelectStep={setCurrentStep} />

            <div className="p-6">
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

      <ToastContainer toasts={toasts} onDismiss={handleDismissToast} />
    </div>
  );
}
