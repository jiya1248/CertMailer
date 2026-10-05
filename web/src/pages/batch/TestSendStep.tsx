import React, { useState, useEffect } from 'react';
import { sendApi, settingsApi } from '../../api';
import { Send, CheckSquare, Square, ArrowRight, ShieldCheck, AlertCircle, AlertTriangle, RefreshCw, CheckCircle2 } from 'lucide-react';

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
      showToast('error', 'Account Not Connected', 'Email account is not connected. Please configure SMTP or Gmail in Settings.');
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
    <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn">
      {/* Step Header */}
      <div className="clean-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-brand-50 text-brand-700 border border-brand-200">
              Step 7 of 10
            </span>
            <span className="text-xs font-semibold text-slate-400">Quality & Safety Gate</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Operator Test Send & Verification</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Send one real test email to verify layout, attachment rendering, and delivery before batch launch.
          </p>
        </div>

        {batch.confirmed_at && (
          <div className="px-3.5 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200/90 rounded-xl text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto shadow-2xs">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Checklist Confirmed</span>
          </div>
        )}
      </div>

      {/* Unconnected Account Warning Banner */}
      {emailAccount && !emailAccount.is_verified && (
        <div className="p-4 bg-rose-50/90 border border-rose-200/90 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3 text-rose-800 text-xs sm:text-sm">
            <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0" />
            <span>Email account is not verified. Please configure and verify your email account in Settings.</span>
          </div>
          <a
            href="/settings"
            className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-xl text-xs transition-colors shrink-0 text-center shadow-xs"
          >
            Configure Settings
          </a>
        </div>
      )}

      {/* Test Email Dispatch Card */}
      <div className="clean-card p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900">1. Send Real Test Email</h3>
          <p className="text-xs text-slate-500 mt-0.5">Dispatches a live probe with the personalized PDF attached</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-end">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Override Destination Email (Optional - defaults to logged-in admin email)
            </label>
            <input
              type="email"
              value={overrideEmail}
              onChange={(e) => setOverrideEmail(e.target.value)}
              placeholder="e.g. myemail@example.com"
              className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs placeholder:text-slate-400"
            />
          </div>
          <button
            onClick={handleSendTest}
            disabled={sendingTest}
            className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white rounded-xl font-semibold shadow-xs hover:shadow-sm flex items-center justify-center gap-2 transition-all text-xs sm:text-sm h-[42px]"
          >
            {sendingTest ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{sendingTest ? 'Sending Test...' : 'Send Test Email Now'}</span>
          </button>
        </div>

        {batch.test_sent_at && (
          <div className="p-3 bg-emerald-50/70 border border-emerald-200/80 rounded-xl flex items-center gap-2 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>Test email dispatched at {new Date(batch.test_sent_at).toLocaleTimeString()} ({new Date(batch.test_sent_at).toLocaleDateString()})</span>
          </div>
        )}
      </div>

      {/* Safety Verification Checklist */}
      <div className="clean-card p-5 sm:p-6 space-y-5">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900">2. Verification Audit Checklist</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Open the received test email and verify each item below. All 5 are required before launching to all recipients.
          </p>
        </div>

        <div className="space-y-2.5">
          {[
            { id: 'name', label: "Recipient name is spelled correctly and properly aligned on the PDF certificate", state: checkName, set: setCheckName },
            { id: 'attachment', label: 'PDF Certificate attachment opens cleanly with high-resolution graphics', state: checkAttachment, set: setCheckAttachment },
            { id: 'email', label: 'Destination email address was delivered and routed without bounces', state: checkEmail, set: setCheckEmail },
            { id: 'format', label: 'Email subject and body text contain resolved personalization variables', state: checkFormat, set: setCheckFormat },
            { id: 'sender', label: 'Sender display name and reply-to match your official organization identity', state: checkSender, set: setCheckSender },
          ].map((item) => (
            <label
              key={item.id}
              onClick={() => item.set(!item.state)}
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all ${
                item.state
                  ? 'bg-emerald-50/80 border-emerald-300 text-emerald-900 shadow-2xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.state ? (
                <CheckSquare className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
              ) : (
                <Square className="w-5 h-5 text-slate-300 flex-shrink-0 mt-0.5" />
              )}
              <span className="text-xs sm:text-sm font-medium leading-relaxed">{item.label}</span>
            </label>
          ))}
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          {!isAllChecked ? (
            <div className="flex items-center gap-2 text-xs text-amber-700 font-medium">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>Complete all 5 checklist items to unlock the send stage.</span>
            </div>
          ) : (
            <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>All items verified and ready for launch</span>
            </span>
          )}

          <button
            onClick={handleConfirmChecklist}
            disabled={!isAllChecked || confirming}
            className="w-full sm:w-auto px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs hover:shadow-sm flex items-center justify-center gap-2 transition-all ml-auto"
          >
            {confirming ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            <span>Confirm Checklist & Unlock Batch Send</span>
          </button>
        </div>
      </div>
    </div>
  );
};
