import React, { useState, useEffect } from 'react';
import { sendApi, settingsApi } from '../../api';
import { Send, CheckSquare, Square, ArrowRight, ShieldCheck, AlertCircle, AlertTriangle } from 'lucide-react';

interface TestSendStepProps {
  batch: any;
  onUpdate: () => void;
  onNext: () => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const TestSendStep: React.FC<TestSendStepProps> = ({ batch, onUpdate, onNext, showToast }) => {
  const [overrideEmail, setOverrideEmail] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [testSent, setTestSent] = useState(Boolean(batch.test_sent_at));
  const [emailAccount, setEmailAccount] = useState<any>(null);

  useEffect(() => {
    settingsApi.getEmailAccount().then(setEmailAccount).catch(() => {});
  }, []);

  // Checklist items
  const [checkName, setCheckName] = useState(false);
  const [checkAttachment, setCheckAttachment] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);
  const [checkFormat, setCheckFormat] = useState(false);
  const [checkSender, setCheckSender] = useState(false);

  const [confirming, setConfirming] = useState(false);

  const handleSendTest = async () => {
    if (!emailAccount?.is_verified) {
      showToast('error', 'Account Not Connected', 'ACSES email account is not connected. Please connect ACSES Gmail in Settings.');
      return;
    }
    setSendingTest(true);
    try {
      await sendApi.sendTest(batch.id, { overrideEmail: overrideEmail || undefined });
      showToast('success', 'Test email sent!', 'Check your inbox for the probe email and attachment.');
      setTestSent(true);
      onUpdate();
    } catch (err: any) {
      showToast('error', 'Test send failed', err.message);
    } finally {
      setSendingTest(false);
    }
  };

  const isAllChecked = checkName && checkAttachment && checkEmail && checkFormat && checkSender;

  const handleConfirmChecklist = async () => {
    if (!isAllChecked) return;
    setConfirming(true);
    try {
      await sendApi.confirmTest(batch.id);
      showToast('success', 'Checklist confirmed!', 'Batch sending is now unlocked.');
      onUpdate();
      onNext();
    } catch (err: any) {
      showToast('error', 'Confirmation failed', err.message);
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="glass-panel p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Step 7: Operator Test Send & Safety Verification</h2>
          <p className="text-sm text-slate-500">
            Send one real test email to your own address and verify every single field before batch launch.
          </p>
        </div>
        {batch.confirmed_at && (
          <div className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Checklist Confirmed
          </div>
        )}
      </div>

      {/* Unconnected Account Warning Banner */}
      {emailAccount && !emailAccount.is_verified && (
        <div className="glass-panel p-4 bg-rose-50 border-rose-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-rose-800 text-sm">
            <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0" />
            <span>ACSES email account is not connected. Connect ACSES Gmail in Settings to send test emails.</span>
          </div>
          <a
            href="/settings"
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl text-xs transition-colors shrink-0 text-center"
          >
            Connect ACSES Gmail
          </a>
        </div>
      )}

      {/* Test Email Dispatch Card */}
      <div className="glass-panel p-6 space-y-4">
        <h3 className="text-base font-bold text-slate-900">1. Send Real Test Email</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Override Destination Email (Optional - defaults to logged-in admin email)
            </label>
            <input
              type="email"
              value={overrideEmail}
              onChange={(e) => setOverrideEmail(e.target.value)}
              placeholder="e.g. myemail@example.com"
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <button
            onClick={handleSendTest}
            disabled={sendingTest}
            className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white rounded-xl font-semibold shadow-lg shadow-brand-600/20 flex items-center justify-center gap-2 transition-all"
          >
            <Send className="w-4 h-4" />
            <span>{sendingTest ? 'Sending Test...' : 'Send Test Email Now'}</span>
          </button>
        </div>
        {batch.test_sent_at && (
          <p className="text-xs text-emerald-600 font-medium">
            &check; Last test email sent at {new Date(batch.test_sent_at).toLocaleString()}
          </p>
        )}
      </div>

      {/* Safety Verification Checklist */}
      <div className="glass-panel p-6 space-y-5">
        <div>
          <h3 className="text-base font-bold text-slate-900">2. Verification Audit Checklist</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Open the received test email and check off each item below. All items are required before launching to all recipients.
          </p>
        </div>

        <div className="space-y-3">
          {[
            { id: 'name', label: "Recipient name is spelled correctly and aligned on the PDF certificate", state: checkName, set: setCheckName },
            { id: 'attachment', label: 'PDF Certificate attachment is attached and opens cleanly', state: checkAttachment, set: setCheckAttachment },
            { id: 'email', label: 'Destination email address is correct and delivered properly', state: checkEmail, set: setCheckEmail },
            { id: 'format', label: 'Email subject and body text are properly formatted with resolved variables', state: checkFormat, set: setCheckFormat },
            { id: 'sender', label: 'Sender display name and reply-to match ACSES configuration', state: checkSender, set: setCheckSender },
          ].map((item) => (
            <label
              key={item.id}
              onClick={() => item.set(!item.state)}
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                item.state
                  ? 'bg-emerald-50/80 border-emerald-300 text-emerald-900'
                  : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {item.state ? (
                <CheckSquare className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
              ) : (
                <Square className="w-5 h-5 text-slate-400 flex-shrink-0 mt-0.5" />
              )}
              <span className="text-sm font-medium">{item.label}</span>
            </label>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
          {!isAllChecked && (
            <div className="flex items-center gap-2 text-xs text-amber-700 font-medium">
              <AlertCircle className="w-4 h-4" />
              <span>Check all 5 items above to unlock batch send.</span>
            </div>
          )}
          <button
            onClick={handleConfirmChecklist}
            disabled={!isAllChecked || confirming}
            className="ml-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl font-semibold shadow-lg shadow-emerald-600/20 flex items-center gap-2 transition-all"
          >
            <ShieldCheck className="w-5 h-5" />
            <span>Confirm Checklist & Unlock Batch Send</span>
          </button>
        </div>
      </div>
    </div>
  );
};
