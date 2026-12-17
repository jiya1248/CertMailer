import React, { useState, useEffect } from 'react';
import { authApi, settingsApi } from '../api';
import { Mail, ShieldCheck, CheckCircle2, AlertTriangle, RefreshCw, Send, LogOut, Key, Globe, X, Lock, User } from 'lucide-react';

interface SettingsProps {
  user?: { id: string; name: string; email: string; emailVerified?: boolean };
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const Settings: React.FC<SettingsProps> = ({ user, showToast }) => {
  const [account, setAccount] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [showTestModal, setShowTestModal] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testName, setTestName] = useState('Alex Morgan');
  const [sendingTest, setSendingTest] = useState(false);

  // Tab mode: 'gmail' or 'smtp' (synced with ?settingsTab= query tag)
  const [activeTab, setActiveTabState] = useState<'gmail' | 'smtp'>(() => {
    const qTab = new URLSearchParams(window.location.search).get('settingsTab');
    return qTab === 'smtp' ? 'smtp' : 'gmail';
  });

  const setActiveTab = (nextTab: 'gmail' | 'smtp', syncUrl = true) => {
    setActiveTabState(nextTab);
    if (!syncUrl) return;
    const params = new URLSearchParams(window.location.search);
    params.set('settingsTab', nextTab);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  };

  // SMTP Form state
  const [fromEmail, setFromEmail] = useState('');
  const [fromName, setFromName] = useState('CertMailer Team');
  const [replyTo, setReplyTo] = useState('');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [verifyingSmtp, setVerifyingSmtp] = useState(false);

  // Account password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);

  const fetchAccount = async () => {
    try {
      const acc = await settingsApi.getEmailAccount();
      setAccount(acc);
      const urlHasTab = new URLSearchParams(window.location.search).has('settingsTab');
      if (acc && !urlHasTab) {
        if (acc.provider === 'smtp') {
          setActiveTab('smtp', false);
        } else {
          setActiveTab('gmail', false);
        }
      }
      if (acc) {
        setFromEmail(acc.from_email || '');
        setFromName(acc.from_name || 'CertMailer Team');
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
      showToast('success', 'Google Account Connected!', 'Google Gmail API authenticated successfully.');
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
      showToast('info', 'Disconnected', 'Google account disconnected.');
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

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast('error', 'Validation Error', 'New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      showToast('error', 'Validation Error', 'New passwords do not match.');
      return;
    }

    setChangingPassword(true);
    try {
      const res = await authApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword: confirmNewPassword,
      });
      showToast('success', 'Password Updated', res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err: any) {
      showToast('error', 'Password Update Failed', err.message);
    } finally {
      setChangingPassword(false);
    }
  };

  const handleResendVerification = async () => {
    setResendingVerification(true);
    try {
      const res = await authApi.resendVerification();
      showToast('success', 'Verification Sent', res.message);
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    } finally {
      setResendingVerification(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 text-center text-slate-500 space-y-3">
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <span className="text-xs font-medium text-slate-400">Loading email settings...</span>
      </div>
    );
  }

  const isConnected = Boolean(account?.is_verified);
  const isGmailOAuth = account?.provider === 'gmail_oauth';

  return (
    <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8 animate-fadeIn">
      {/* Header Panel */}
      <div className="clean-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center border border-brand-100">
              <Mail className="w-4 h-4" />
            </div>
            <span>Official Email Dispatch Settings</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl">
            Authenticate your official organization email account to dispatch personalized certificates directly to recipient inboxes.
          </p>
        </div>

        {isConnected ? (
          <div className="px-3.5 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200/90 rounded-xl text-xs font-bold flex items-center gap-2 shrink-0 self-start md:self-auto shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Connected & Verified</span>
          </div>
        ) : (
          <div className="px-3.5 py-1.5 bg-rose-50 text-rose-700 border border-rose-200/90 rounded-xl text-xs font-bold flex items-center gap-2 shrink-0 self-start md:self-auto shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            <span>Account Not Connected</span>
          </div>
        )}
      </div>

      {/* Provider Selection Segmented Control */}
      <div className="flex bg-slate-200/70 p-1 rounded-2xl w-full sm:w-auto">
        <button
          onClick={() => setActiveTab('gmail')}
          className={`flex-1 sm:flex-initial px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 rounded-xl transition-all ${
            activeTab === 'gmail'
              ? 'bg-white text-brand-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>Google Gmail API</span>
          <span className="hidden sm:inline-block px-1.5 py-0.5 rounded text-[10px] uppercase font-bold bg-brand-50 text-brand-700 border border-brand-200">
            OAuth 2.0
          </span>
        </button>
        <button
          onClick={() => setActiveTab('smtp')}
          className={`flex-1 sm:flex-initial px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 rounded-xl transition-all ${
            activeTab === 'smtp'
              ? 'bg-white text-brand-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Key className="w-4 h-4" />
          <span>Custom SMTP Password</span>
        </button>
      </div>

      {/* TAB 1: Google Gmail API (OAuth 2.0) */}
      {activeTab === 'gmail' && (
        <div className="space-y-6">
          <div className="clean-card p-5 sm:p-6 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Google Gmail API Integration</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Connect your Google Account via official OAuth 2.0. Passwords are never shared or stored.
                </p>
              </div>

              {isConnected && isGmailOAuth ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setShowTestModal(true)}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-xs hover:shadow-sm flex items-center gap-1.5 transition-all"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Test Email</span>
                  </button>
                  <button
                    onClick={handleDisconnectGoogle}
                    className="px-3 py-2 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 rounded-xl text-xs font-semibold border border-slate-200 hover:border-rose-200 transition-all flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Disconnect</span>
                  </button>
                </div>
              ) : null}
            </div>

            {/* Account Status Card */}
            <div className="bg-slate-50/70 rounded-2xl p-5 border border-slate-200/80 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Email Provider</div>
                  <div className="text-sm font-bold text-slate-800 mt-1 flex items-center gap-2">
                    <Globe className="w-4 h-4 text-brand-600" />
                    <span>Google Gmail API</span>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Connected Google Account</div>
                  <div className="text-sm font-mono font-bold text-slate-900 mt-1 break-all">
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
                  <button
                    onClick={handleConnectGoogle}
                    disabled={connectingGoogle}
                    className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-800 rounded-xl text-xs font-semibold border border-slate-200 transition-all flex items-center gap-2 shadow-xs"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-brand-600 ${connectingGoogle ? 'animate-spin' : ''}`} />
                    <span>Reconnect Google Account</span>
                  </button>
                ) : (
                  <button
                    onClick={handleConnectGoogle}
                    disabled={connectingGoogle}
                    className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold rounded-xl shadow-xs hover:shadow-sm flex items-center gap-2 transition-all text-xs sm:text-sm"
                  >
                    {connectingGoogle ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Globe className="w-4 h-4" />
                    )}
                    <span>Connect Google Account</span>
                  </button>
                )}
              </div>
            </div>

            {/* Information Notice */}
            <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="font-semibold text-slate-800">OAuth Setup Guide:</div>
              <p className="text-slate-600">
                To connect via Google&apos;s OAuth consent screen, configure <code className="text-brand-600 font-mono px-1 py-0.5 bg-white border border-slate-200 rounded">GOOGLE_CLIENT_ID</code> and <code className="text-brand-600 font-mono px-1 py-0.5 bg-white border border-slate-200 rounded">GOOGLE_CLIENT_SECRET</code> in your environment.
              </p>
              <div className="p-3 bg-brand-50/70 border border-brand-200/80 rounded-xl text-slate-700">
                <strong className="text-brand-700 block mb-1">Using Gmail App Password?</strong>
                Click the <strong>&quot;Custom SMTP Password&quot;</strong> tab above to configure your verified 16-character App Password directly.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Custom SMTP */}
      {activeTab === 'smtp' && (
        <form onSubmit={handleSaveSmtp} className="clean-card p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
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
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-xs hover:shadow-sm flex items-center gap-1.5 transition-all self-start sm:self-auto"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Test Email</span>
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">From Sender Email</label>
              <input
                type="email"
                required
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                placeholder="e.g. sender@example.com"
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">From Display Name</label>
              <input
                type="text"
                required
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="e.g. CertMailer Team"
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Reply-To Email (Optional)</label>
              <input
                type="email"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                placeholder="e.g. support@example.com"
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">SMTP Username</label>
              <input
                type="email"
                required
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                placeholder="e.g. sender@example.com"
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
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
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
              />
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button
              type="submit"
              disabled={verifyingSmtp}
              className="px-6 py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-semibold rounded-xl shadow-xs hover:shadow-sm flex items-center gap-2 transition-all text-xs sm:text-sm"
            >
              {verifyingSmtp ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>{verifyingSmtp ? 'Verifying SMTP Account...' : 'Save & Verify Account'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Account & Security Section */}
      {user && (
        <div className="clean-card p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center border border-brand-100">
                <User className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Account &amp; Security</h3>
                <p className="text-xs text-slate-500">
                  Signed in as <strong>{user.name}</strong> ({user.email})
                </p>
              </div>
            </div>

            {user.emailVerified ? (
              <span className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Email Verified</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={resendingVerification}
                className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${resendingVerification ? 'animate-spin' : ''}`} />
                <span>Resend Verification Email</span>
              </button>
            )}
          </div>

          <form onSubmit={handleChangePassword} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Current Password</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Confirm New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
                />
              </div>
              <button
                type="submit"
                disabled={changingPassword}
                className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{changingPassword ? 'Saving...' : 'Update'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Test Email Modal */}
      {showTestModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5 shadow-2xl animate-slideUp relative">
            <button
              onClick={() => setShowTestModal(false)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center border border-brand-100">
                <Send className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Send Real Test Email</h3>
                <p className="text-xs text-slate-500">Dispatch a probe certificate email</p>
              </div>
            </div>

            <form onSubmit={handleSendTestEmail} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Test Recipient Email Address
                </label>
                <input
                  type="email"
                  required
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="e.g. example@gmail.com"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Test Participant Name
                </label>
                <input
                  type="text"
                  required
                  value={testName}
                  onChange={(e) => setTestName(e.target.value)}
                  placeholder="e.g. Alex Morgan"
                  className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
                />
              </div>

              <div className="text-xs text-slate-600 bg-slate-50 p-3.5 rounded-xl border border-slate-200 leading-relaxed">
                The backend will generate a test certificate for <strong className="text-slate-900">{testName || 'Participant'}</strong>, attach the PDF, and dispatch it via your connected account (<strong className="text-slate-900">{account?.from_email}</strong>).
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100">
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
                  className="px-5 py-2 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs hover:shadow-sm flex items-center gap-1.5 transition-all"
                >
                  {sendingTest ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{sendingTest ? 'Sending...' : 'Send Test Email'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
