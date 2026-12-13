import React, { Component, ErrorInfo } from 'react';
import { MailerDashboard } from '../web/MailerDashboard';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface MailerSectionProps {
  userId?: string;
  userName?: string;
  showToast?: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
  onNavigateToSettings?: () => void;
  onNavigateToCombined?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class MailerErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Mailer Section render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl border border-rose-200 p-8 shadow-xs text-center max-w-xl mx-auto my-8 space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Mailer Automation Recovered from Error</h3>
            <p className="text-xs text-slate-500 mt-1">
              {this.state.error?.message || 'An unexpected error occurred while rendering the Mailer workspace.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              onClick={() => {
                try {
                  localStorage.removeItem('certmailer_mailer_campaigns_v2');
                } catch {}
                window.location.reload();
              }}
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset Cache & Reload</span>
            </button>
            <button
              onClick={() => (window.location.href = '/?tab=dashboard')}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
            >
              Go to Certificates
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Drop-in Section for CertMailer main layout.
 * Once approved, this component connects directly into App.tsx as the 'Mailer' tab.
 */
export const MailerSection: React.FC<MailerSectionProps> = ({ userId, userName, showToast, onNavigateToSettings, onNavigateToCombined }) => {
  return (
    <MailerErrorBoundary>
      <MailerDashboard
        userId={userId}
        userName={userName}
        showToast={showToast}
        onNavigateToSettings={onNavigateToSettings}
        onNavigateToCombined={onNavigateToCombined}
      />
    </MailerErrorBoundary>
  );
};

export default MailerSection;
