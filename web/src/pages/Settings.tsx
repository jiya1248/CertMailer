import React, { useState, useEffect } from 'react';
import { settingsApi } from '../api';
import { Mail, ShieldCheck, CheckCircle2, AlertTriangle, RefreshCw, Send, LogOut, Key, Globe } from 'lucide-react';

interface SettingsProps {
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const Settings: React.FC<SettingsProps> = ({ showToast }) => {
  const [account, setAccount] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [showTestModal, setShowTestModal] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testName, setTestName] = useState('Jiya Nahar');
  const [sendingTest, setSendingTest] = useState(false);

  // Tab mode: 'gmail' or 'smtp'
  const [activeTab, setActiveTab] = useState<'gmail' | 'smtp'>('gmail');

  // SMTP Form state
  const [fromEmail, setFromEmail] = useState('');
  const [fromName, setFromName] = useState('ACSES Team');
  const [replyTo, setReplyTo] = useState('');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [verifyingSmtp, setVerifyingSmtp] = useState(false);

  const fetchAccount = async () => {
    try {
      const acc = await settingsApi.getEmailAccount();
      setAccount(acc);
      if (acc) {
        if (acc.provider === 'smtp') {
          setActiveTab('smtp');
        } else {
          setActiveTab('gmail');
        }
        setFromEmail(acc.from_email || '');
        setFromName(acc.from_name || 'ACSES Team');
        setReplyTo(acc.reply_to || '');
        setSmtpUser(acc.smtp_user || '');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccount();

    // Check URL query parameters for Google OAuth callback state
    const params = new URLSearchParams(window.location.search);
    if (params.get('oauth_success')) {
      showToast('success', 'ACSES Gmail Connected!', 'Google Gmail API authenticated successfully.');
      window.history.replaceState({}, document.title, window.location.pathname);
      fetchAccount();
    } else if (params.get('oauth_error')) {
      showToast('error', 'Google OAuth Error', decodeURIComponent(params.get('oauth_error') || 'OAuth authentication failed.'));
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const handleConnectGoogle = async () => {
    setConnectingGoogle(true);
    try {
      const res = await settingsApi.getGoogleAuthUrl();
      if (res.url) {
        window.location.href = res.url;
      } else {
        showToast('error', 'Google OAuth Error', 'Failed to generate Google authorization URL.');
      }
    } catch (err: any) {
      showToast('error', 'Google OAuth Configuration Error', err.message);
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    try {
      await settingsApi.disconnectGoogle();
      showToast('info', 'Disconnected', 'ACSES Google Gmail account disconnected.');
      fetchAccount();
    } catch (err: any) {
      showToast('error', 'Disconnect Error', err.message);
    }
  };

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmail || !testName) {
      showToast('error', 'Validation Error', 'Please enter test recipient email and participant name.');
      return;
    }

    setSendingTest(true);
    try {
      const res = await settingsApi.sendTestEmail({
        recipientEmail: testEmail,
        recipientName: testName,
      });

      showToast('success', 'Test Email Sent!', res.message);
      setShowTestModal(false);
      setTestEmail('');
      fetchAccount();
    } catch (err: any) {
      showToast('error', 'Test Send Failed', err.message);
    } finally {
      setSendingTest(false);
    }
  };

  const handleSaveSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromEmail || !smtpUser || (!account?.is_verified && !smtpPassword)) {
      showToast('error', 'Validation Error', 'Please complete all required SMTP fields.');
      return;
    }

    setVerifyingSmtp(true);
    try {
      const res = await settingsApi.verifyEmailAccount({
        fromEmail,
        fromName,
        replyTo: replyTo || undefined,
        smtpUser,
        smtpPassword,
      });

      showToast('success', 'SMTP Account Verified!', res.message);
      setSmtpPassword('');
      fetchAccount();
    } catch (err: any) {
      showToast('error', 'SMTP Verification Failed', err.message);
    } finally {
      setVerifyingSmtp(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading email settings...</div>;
  }

  const isConnected = Boolean(account?.is_verified);
  const isGmailOAuth = account?.provider === 'gmail_oauth';

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Header Panel */}
      <div className="glass-panel p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Mail className="w-6 h-6 text-brand-600" />
            <span>Official Email Dispatch Settings</span>
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Authenticate the official ACSES email account to dispatch personalized certificates directly to recipient inboxes.
          </p>
        </div>

        {isConnected ? (
          <div className="px-3.5 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Connected & Verified</span>
          </div>
        ) : (
          <div className="px-3.5 py-2 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-2 shrink-0">
            <AlertTriangle className="w-4 h-4 text-rose-600" />
            <span>ACSES Account Not Connected</span>
          </div>
        )}
      </div>

      {/* Provider Selection Tabs */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveTab('gmail')}
          className={`px-5 py-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition-all ${
            activeTab === 'gmail'
              ? 'border-brand-600 text-brand-600 bg-brand-50/50'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>Google Gmail API (OAuth 2.0)</span>
          <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-brand-50 text-brand-700 border border-brand-200">
            Recommended
          </span>
        </button>
        <button
          onClick={() => setActiveTab('smtp')}
          className={`px-5 py-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition-all ${
            activeTab === 'smtp'
              ? 'border-brand-600 text-brand-600 bg-brand-50/50'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Key className="w-4 h-4" />
          <span>Custom SMTP App Password</span>
        </button>
      </div>

      {/* TAB 1: Google Gmail API (OAuth 2.0) */}
      {activeTab === 'gmail' && (
        <div className="space-y-6">
          <div className="glass-panel p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Google Gmail API Integration</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Connect the ACSES Google Account via official OAuth 2.0. Passwords are never shared or stored.
                </p>
              </div>

              {isConnected && isGmailOAuth ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowTestModal(true)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-emerald-600/20 flex items-center gap-1.5 transition-all"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Test Email</span>
                  </button>
                  <button
                    onClick={handleDisconnectGoogle}
                    className="px-3 py-2 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 rounded-xl text-xs font-semibold border border-slate-200 hover:border-rose-300 transition-all flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Disconnect</span>
                  </button>
                </div>
              ) : null}
            </div>

            {/* Account Status Card */}
            <div className="bg-slate-50/80 rounded-2xl p-6 border border-slate-200 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Email Provider</div>
                  <div className="text-sm font-bold text-slate-800 mt-1 flex items-center gap-2">
                    <Globe className="w-4 h-4 text-brand-600" />
                    <span>Google Gmail API</span>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Connected ACSES Account</div>
                  <div className="text-sm font-mono font-bold text-slate-900 mt-1">
                    {isConnected && isGmailOAuth && account?.from_email ? (
                      <span className="text-emerald-600 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        {account.from_email}
                      </span>
                    ) : (
                      <span className="text-rose-600 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" />
                        Not connected
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-3">
                {isConnected && isGmailOAuth ? (
                  <>
                    <button
                      onClick={handleConnectGoogle}
                      disabled={connectingGoogle}
                      className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold border border-slate-300 transition-all flex items-center gap-2"
                    >
                      {connectingGoogle ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4 text-brand-600" />}
                      <span>Reconnect ACSES Gmail</span>
                    </button>
                  </>
                ) : (
                  <button
                    onClick={handleConnectGoogle}
                    disabled={connectingGoogle}
                    className="px-6 py-3 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-bold rounded-xl shadow-lg shadow-brand-600/25 flex items-center gap-2 transition-all text-sm"
                  >
                    {connectingGoogle ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Globe className="w-4 h-4" />
                    )}
                    <span>Connect ACSES Gmail Account</span>
                  </button>
                )}
              </div>
            </div>

            {/* Information Notice */}
            <div className="text-xs text-slate-600 space-y-3 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="font-semibold text-slate-800">Why Google OAuth Needs Environment Setup:</div>
              <p className="text-slate-600">
                To connect via Google&apos;s official OAuth screen, Google requires a <code className="text-brand-600 font-mono">GOOGLE_CLIENT_ID</code> and <code className="text-brand-600 font-mono">GOOGLE_CLIENT_SECRET</code> from Google Cloud Console in your <code className="text-slate-800 font-mono">.env</code> file.
              </p>
              <div className="p-3 bg-brand-50/80 border border-brand-200 rounded-lg text-slate-700">
                <strong className="text-brand-700 block mb-1">Already using Gmail SMTP?</strong>
                If you use a Gmail App Password, click the <strong>&quot;Custom SMTP App Password&quot;</strong> tab above — your <code className="text-emerald-600 font-mono">acses25@gmail.com</code> SMTP account is already verified and sending real emails!
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Custom SMTP */}
      {activeTab === 'smtp' && (
        <form onSubmit={handleSaveSmtp} className="glass-panel p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Custom SMTP Configuration</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure standard SMTP credentials with AES-256 encrypted password storage.
              </p>
            </div>

            {isConnected && !isGmailOAuth ? (
              <button
                type="button"
                onClick={() => setShowTestModal(true)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-emerald-600/20 flex items-center gap-1.5 transition-all"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Test Email</span>
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">From Sender Email</label>
              <input
                type="email"
                required
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                placeholder="e.g. acses.team@gmail.com"
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">From Display Name</label>
              <input
                type="text"
                required
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="e.g. ACSES Team"
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reply-To Email (Optional)</label>
              <input
                type="email"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                placeholder="e.g. support@example.com"
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SMTP Username</label>
              <input
                type="email"
                required
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                placeholder="e.g. acses.team@gmail.com"
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Gmail 16-Character App Password
              </label>
              <input
                type="password"
                required={!account?.is_verified}
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
                placeholder={
                  account?.is_verified && !isGmailOAuth
                    ? '•••••••••••••••• (Encrypted at rest - enter new password to update)'
                    : 'Enter 16-character app password'
                }
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-200">
            <button
              type="submit"
              disabled={verifyingSmtp}
              className="px-6 py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold rounded-xl shadow-lg shadow-brand-600/20 flex items-center gap-2 transition-all"
            >
              {verifyingSmtp ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>{verifyingSmtp ? 'Verifying SMTP Account...' : 'Save & Verify Account'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Test Email Modal */}
      {showTestModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Send className="w-5 h-5 text-brand-600" />
                <span>Send Real Test Email</span>
              </h3>
              <button
                onClick={() => setShowTestModal(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSendTestEmail} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Test Recipient Email Address</label>
                <input
                  type="email"
                  required
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="e.g. example@gmail.com"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Test Participant Name</label>
                <input
                  type="text"
                  required
                  value={testName}
                  onChange={(e) => setTestName(e.target.value)}
                  placeholder="e.g. Jiya Nahar"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                />
              </div>

              <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200 leading-relaxed">
                The backend will generate a test certificate for <strong className="text-slate-900">{testName || 'Participant'}</strong>, attach the PDF, and dispatch it via your connected account (<strong className="text-slate-900">{account?.from_email}</strong>).
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowTestModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingTest}
                  className="px-5 py-2 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-lg shadow-brand-600/20 flex items-center gap-1.5 transition-all"
                >
                  {sendingTest ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>{sendingTest ? 'Sending Email...' : 'SEND TEST EMAIL'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
