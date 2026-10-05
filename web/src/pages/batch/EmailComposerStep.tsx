import React, { useState, useEffect, useRef } from 'react';
import { emailApi, recipientsApi } from '../../api';
import { ArrowRight, Save, Eye, Sparkles, Mail, Paperclip, Check, Copy, Tag, Search } from 'lucide-react';

interface EmailComposerStepProps {
  batch: any;
  onUpdate: () => void;
  onNext: () => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

interface QueryTagItem {
  tag: string;
  label: string;
  isCustom?: boolean;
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
  const [copiedTag, setCopiedTag] = useState<string | null>(null);
  const [tagSearch, setTagSearch] = useState('');
  const [activeInput, setActiveInput] = useState<'subject' | 'body'>('body');

  const subjectInputRef = useRef<HTMLInputElement>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);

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

  // Extract dynamic spreadsheet query tags from extra_fields
  const dynamicQueryTags: QueryTagItem[] = [];
  if (recipients.length > 0) {
    const customKeysSet = new Set<string>();
    recipients.forEach((r) => {
      if (r.extra_fields) {
        try {
          const parsed = typeof r.extra_fields === 'string' ? JSON.parse(r.extra_fields) : r.extra_fields;
          Object.keys(parsed).forEach((k) => customKeysSet.add(k));
        } catch {}
      }
    });
    customKeysSet.forEach((key) => {
      dynamicQueryTags.push({
        tag: `{{${key}}}`,
        label: `Spreadsheet: ${key}`,
        isCustom: true,
      });
    });
  }

  const standardQueryTags: QueryTagItem[] = [
    { tag: '{{Name}}', label: "Recipient Name" },
    { tag: '{{Email}}', label: "Recipient Email" },
    { tag: '{{EventName}}', label: "Event Name" },
    { tag: '{{BatchName}}', label: "Batch Name" },
    { tag: '{{Date}}', label: "Current Date" },
    { tag: '{{CertificateId}}', label: "Certificate ID" },
    { tag: '{{RowIndex}}', label: "Row #" },
  ];

  const allQueryTags = [...standardQueryTags, ...dynamicQueryTags];

  const filteredQueryTags = allQueryTags.filter(
    (t) =>
      t.tag.toLowerCase().includes(tagSearch.toLowerCase()) ||
      t.label.toLowerCase().includes(tagSearch.toLowerCase())
  );

  const insertQueryTag = (tag: string) => {
    if (activeInput === 'subject') {
      const input = subjectInputRef.current;
      if (input) {
        const start = input.selectionStart || 0;
        const end = input.selectionEnd || 0;
        const newText = subject.substring(0, start) + tag + subject.substring(end);
        setSubject(newText);
        setTimeout(() => {
          input.focus();
          input.setSelectionRange(start + tag.length, start + tag.length);
        }, 0);
      } else {
        setSubject((prev: string) => prev + tag);
      }
    } else {
      const textarea = bodyTextareaRef.current;
      if (textarea) {
        const start = textarea.selectionStart || 0;
        const end = textarea.selectionEnd || 0;
        const newText = bodyText.substring(0, start) + tag + bodyText.substring(end);
        setBodyText(newText);
        setTimeout(() => {
          textarea.focus();
          textarea.setSelectionRange(start + tag.length, start + tag.length);
        }, 0);
      } else {
        setBodyText((prev: string) => prev + tag);
      }
    }
  };

  const copyQueryTag = (tag: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(tag);
    setCopiedTag(tag);
    setTimeout(() => setCopiedTag(null), 2000);
  };

  const handleProceed = async () => {
    await handleSave();
    onNext();
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fadeIn">
      {/* Step Header */}
      <div className="clean-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-brand-50 text-brand-700 border border-brand-200">
              Step 6 of 10
            </span>
            <span className="text-xs font-semibold text-slate-400">Email Personalization</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Customize Email Subject & Body</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Craft the personalized email message with dynamic query tags resolved per recipient.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors shadow-2xs"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Draft'}</span>
          </button>
          <button
            onClick={handleProceed}
            className="px-5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs hover:shadow-sm flex items-center gap-2 transition-all"
          >
            <span>Send Test Email</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Query Tags Palette Card */}
      <div className="clean-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-brand-600" />
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Personalization Query Tags{' '}
              <span className="text-xs font-normal text-slate-400">
                (Click to insert into {activeInput === 'subject' ? 'Subject' : 'Body'})
              </span>
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setActiveInput('subject')}
                className={`px-2.5 py-0.5 rounded-md transition-all ${
                  activeInput === 'subject'
                    ? 'bg-white text-brand-700 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Insert to Subject
              </button>
              <button
                type="button"
                onClick={() => setActiveInput('body')}
                className={`px-2.5 py-0.5 rounded-md transition-all ${
                  activeInput === 'body'
                    ? 'bg-white text-brand-700 shadow-2xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Insert to Body
              </button>
            </div>

            {allQueryTags.length > 6 && (
              <div className="relative">
                <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter tags..."
                  value={tagSearch}
                  onChange={(e) => setTagSearch(e.target.value)}
                  className="pl-6.5 pr-2 py-0.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-brand-500 w-28 sm:w-36"
                />
              </div>
            )}
          </div>
        </div>

        {/* Query Tags List */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {filteredQueryTags.map((item) => {
            const isJustCopied = copiedTag === item.tag;
            return (
              <button
                key={item.tag}
                type="button"
                onClick={() => insertQueryTag(item.tag)}
                title={`${item.label} • Click to insert, or copy`}
                className={`group flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-medium border transition-all ${
                  item.isCustom
                    ? 'bg-amber-50/70 hover:bg-amber-100 text-amber-900 border-amber-200'
                    : 'bg-brand-50 hover:bg-brand-100 text-brand-800 border-brand-200/90'
                }`}
              >
                <Sparkles className="w-3 h-3 text-brand-600 group-hover:scale-110 transition-transform" />
                <span>{item.tag}</span>
                <span className="text-[10px] text-slate-400 font-sans hidden sm:inline">
                  ({item.label})
                </span>
                <span
                  onClick={(e) => copyQueryTag(item.tag, e)}
                  className="p-0.5 text-slate-400 hover:text-slate-700 rounded transition-colors ml-0.5"
                  title="Copy tag to clipboard"
                >
                  {isJustCopied ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3 opacity-60 group-hover:opacity-100" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Email Editor Panel */}
        <div className="clean-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Mail className="w-4 h-4 text-brand-600" />
            <h3 className="text-sm sm:text-base font-bold text-slate-900">Email Template Editor</h3>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700">Subject Line</label>
                <span className="text-[11px] text-slate-400">Supports query tags</span>
              </div>
              <input
                ref={subjectInputRef}
                type="text"
                value={subject}
                onFocus={() => setActiveInput('subject')}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Your Official Certificate for {{EventName}}"
                className="w-full bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 shadow-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700">Email Message Body</label>
                <span className="text-[11px] text-slate-400">Supports query tags</span>
              </div>
              <textarea
                ref={bodyTextareaRef}
                rows={9}
                value={bodyText}
                onFocus={() => setActiveInput('body')}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Write your email body..."
                className="w-full bg-white border border-slate-200 rounded-xl p-3.5 text-sm font-sans text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 leading-relaxed shadow-xs"
              />
            </div>
          </div>
        </div>

        {/* Resolved Live Preview Panel */}
        <div className="clean-card p-5 sm:p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-brand-600" />
                <h3 className="text-sm sm:text-base font-bold text-slate-900">Resolved Live Preview</h3>
              </div>
              {recipients.length > 0 && (
                <select
                  value={selectedRecipientId}
                  onChange={(e) => setSelectedRecipientId(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-700 shadow-2xs max-w-[200px] truncate"
                >
                  {recipients.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Email message mockup container */}
            <div className="bg-slate-50/80 rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-3 shadow-2xs">
              <div className="space-y-1 text-xs border-b border-slate-200/80 pb-3">
                <div className="flex items-baseline gap-2">
                  <span className="font-semibold text-slate-500 w-14">Subject:</span>
                  <span className="text-slate-900 font-bold">{resolvedPreview?.subject}</span>
                </div>
              </div>

              <div className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap font-sans leading-relaxed min-h-[160px] py-1">
                {resolvedPreview?.bodyText}
              </div>

              <div className="pt-3 border-t border-slate-200/80 flex items-center gap-2 text-xs text-slate-600 bg-white p-2.5 rounded-xl border border-slate-200/60 shadow-2xs">
                <div className="w-6 h-6 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
                  <Paperclip className="w-3.5 h-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-slate-900 text-xs truncate">Certificate_{batch.name || 'Batch'}.pdf</div>
                  <div className="text-[10px] text-slate-400">PDF Document Attachment (Automated)</div>
                </div>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 mt-2 text-center">
            Query tags resolve automatically against each recipient's record.
          </p>
        </div>
      </div>
    </div>
  );
};
