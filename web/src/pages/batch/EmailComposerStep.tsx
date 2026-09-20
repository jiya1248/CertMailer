import React, { useState, useEffect } from 'react';
import { emailApi, recipientsApi } from '../../api';
import { ArrowRight, Save, Eye, Sparkles } from 'lucide-react';

interface EmailComposerStepProps {
  batch: any;
  onUpdate: () => void;
  onNext: () => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const EmailComposerStep: React.FC<EmailComposerStepProps> = ({
  batch,
  onUpdate,
  onNext,
  showToast,
}) => {
  const [subject, setSubject] = useState(batch.email_subject || 'Your Certificate of Completion for {{EventName}}');
  const [bodyText, setBodyText] = useState(
    batch.email_body_text ||
      'Dear {{Name}},\n\nCongratulations on successfully completing {{EventName}}!\n\nYour official certificate is attached to this email as a PDF document.\n\nBest regards,\n{{BatchName}} Team'
  );
  const [recipients, setRecipients] = useState<any[]>([]);
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>('');
  const [resolvedPreview, setResolvedPreview] = useState<{ subject: string; bodyText: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    recipientsApi.list(batch.id).then((list) => {
      setRecipients(list);
      if (list.length > 0) setSelectedRecipientId(list[0].id);
    });
  }, [batch.id]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await emailApi.updateTemplate(batch.id, { subject, bodyText });
      showToast('success', 'Email template saved');
      onUpdate();
    } catch (err: any) {
      showToast('error', 'Save error', err.message);
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    emailApi.renderPreview(batch.id, selectedRecipientId || undefined).then((res) => {
      setResolvedPreview(res);
    });
  }, [batch.id, subject, bodyText, selectedRecipientId]);

  const insertVariable = (varName: string) => {
    const varTag = `{{${varName}}}`;
    setBodyText((prev: string) => prev + varTag);
  };

  const handleProceed = async () => {
    await handleSave();
    onNext();
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="glass-panel p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Step 6: Customize Email Subject & Body</h2>
          <p className="text-sm text-slate-500">
            Design the email message sent to each participant. Insert personalized variables like {'{{Name}}'}.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>Save Template</span>
          </button>
          <button
            onClick={handleProceed}
            className="px-5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-sm font-semibold shadow-lg shadow-brand-600/20 flex items-center gap-2 transition-all"
          >
            <span>Next: Send Test Email</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Email Editor Panel */}
        <div className="glass-panel p-6 space-y-5">
          <h3 className="text-base font-bold text-slate-900">Email Template Editor</h3>

          {/* Variable Palette */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Available Variables (Click to Insert)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {['Name', 'Email', 'EventName', 'BatchName'].map((v) => (
                <button
                  key={v}
                  onClick={() => insertVariable(v)}
                  className="px-2.5 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 rounded-lg text-xs font-mono font-semibold transition-colors flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3 text-brand-600" />
                  <span>{`{{${v}}}`}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Subject</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Body (Plain Text)</label>
              <textarea
                rows={10}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl p-3.5 text-sm font-sans text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 leading-relaxed"
              />
            </div>
          </div>
        </div>

        {/* Resolved Live Preview Panel */}
        <div className="glass-panel p-6 space-y-4 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-brand-600" />
              <h3 className="text-base font-bold text-slate-900">Live Resolved Preview</h3>
            </div>
            {recipients.length > 0 && (
              <select
                value={selectedRecipientId}
                onChange={(e) => setSelectedRecipientId(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs text-slate-700"
              >
                {recipients.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.email})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex-1 bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="text-xs text-slate-500 border-b border-slate-200 pb-2">
              <span className="font-semibold text-slate-700">Subject: </span>
              <span className="text-slate-900 font-medium">{resolvedPreview?.subject}</span>
            </div>
            <div className="text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">
              {resolvedPreview?.bodyText}
            </div>
            <div className="pt-4 border-t border-slate-200 text-xs text-slate-500 italic">
              &bull; Attachment: PDF Certificate will be attached automatically
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
