import React, { useState } from 'react';
import { Sparkles, Eye, ChevronLeft, ChevronRight, Tag, Paperclip, Send } from 'lucide-react';
import { AttachmentMeta } from '../types';

interface EmailPersonalizerProps {
  subject: string;
  body: string;
  greetingPrefix: string;
  emailColumn: string;
  nameColumn: string;
  availableColumns: string[];
  sampleRows: Record<string, any>[];
  attachments: AttachmentMeta[];
  onChangeSubject: (val: string) => void;
  onChangeBody: (val: string) => void;
}

export const EmailPersonalizer: React.FC<EmailPersonalizerProps> = ({
  subject,
  body,
  greetingPrefix,
  emailColumn,
  nameColumn,
  availableColumns,
  sampleRows,
  attachments,
  onChangeSubject,
  onChangeBody,
}) => {
  const [activePreviewIndex, setActivePreviewIndex] = useState(0);

  const insertTagToBody = (tag: string) => {
    onChangeBody(body + tag);
  };

  const insertTagToSubject = (tag: string) => {
    onChangeSubject(subject + ' ' + tag);
  };

  // Compute live rendered preview for the active preview row
  const currentRow = sampleRows[activePreviewIndex] || {};
  const currentName = (nameColumn && currentRow[nameColumn] ? currentRow[nameColumn] : 'Jane Doe').trim();
  const currentEmail = (emailColumn && currentRow[emailColumn] ? currentRow[emailColumn] : 'recipient@example.com').trim();
  const firstName = currentName.split(/\s+/)[0] || currentName;
  const greeting = `${greetingPrefix} ${currentName},`;

  let renderedSubject = subject
    .replace(/\{\{\s*name\s*\}\}/gi, currentName)
    .replace(/\{\{\s*first_name\s*\}\}/gi, firstName)
    .replace(/\{\{\s*email\s*\}\}/gi, currentEmail);

  let renderedBody = body
    .replace(/\{\{\s*dear\s+name\s*\}\}/gi, greeting)
    .replace(/\{\{\s*dear_name\s*\}\}/gi, greeting)
    .replace(/\{\{\s*greeting\s*\}\}/gi, greeting)
    .replace(/\{\{\s*name\s*\}\}/gi, currentName)
    .replace(/\{\{\s*first_name\s*\}\}/gi, firstName)
    .replace(/\{\{\s*email\s*\}\}/gi, currentEmail);

  // Replace any custom column tokens
  for (const col of availableColumns) {
    const val = currentRow[col] != null ? String(currentRow[col]) : '';
    const reg = new RegExp(`\\{\\{\\s*${col}\\s*\\}\\}`, 'gi');
    renderedSubject = renderedSubject.replace(reg, val);
    renderedBody = renderedBody.replace(reg, val);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-6">
      <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-500" />
            Email Composer & Automated Personalization
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Craft your message. Dynamic tokens will automatically fetch and insert each recipient's name and details.
          </p>
        </div>
      </div>

      {/* Dynamic Token Shortcuts Bar */}
      <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5 space-y-2">
        <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5 uppercase tracking-wider">
          <Tag className="w-3.5 h-3.5 text-brand-600" /> Quick-Insert Personalization Tags
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => insertTagToBody(`{{dear_name}}\n\n`)}
            className="px-3 py-1 bg-white hover:bg-brand-50 text-brand-700 font-semibold text-xs rounded-lg border border-brand-200/80 shadow-2xs transition-all flex items-center gap-1 hover:border-brand-300"
          >
            <span>+</span> <span>{greetingPrefix} {"{{name}}"},</span>
          </button>
          <button
            type="button"
            onClick={() => insertTagToBody(`{{name}}`)}
            className="px-3 py-1 bg-white hover:bg-slate-100 text-slate-800 font-medium text-xs rounded-lg border border-slate-200 shadow-2xs transition-all"
          >
            {"{{name}}"} (Full Name)
          </button>
          <button
            type="button"
            onClick={() => insertTagToBody(`{{first_name}}`)}
            className="px-3 py-1 bg-white hover:bg-slate-100 text-slate-800 font-medium text-xs rounded-lg border border-slate-200 shadow-2xs transition-all"
          >
            {"{{first_name}}"} (First Name)
          </button>
          <button
            type="button"
            onClick={() => insertTagToBody(`{{email}}`)}
            className="px-3 py-1 bg-white hover:bg-slate-100 text-slate-800 font-medium text-xs rounded-lg border border-slate-200 shadow-2xs transition-all"
          >
            {"{{email}}"}
          </button>

          {/* Any other columns */}
          {availableColumns
            .filter((c) => c !== emailColumn && c !== nameColumn)
            .slice(0, 6)
            .map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => insertTagToBody(`{{${col}}}`)}
                className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-600 text-xs rounded-lg border border-slate-200 shadow-2xs transition-all"
              >
                {"{{"}
                {col}
                {"}}"}
              </button>
            ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Editor Left Column */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">Subject Line</label>
              <button
                type="button"
                onClick={() => insertTagToSubject(`{{name}}`)}
                className="text-[11px] text-brand-600 hover:text-brand-700 font-semibold"
              >
                + Insert {"{{name}}"}
              </button>
            </div>
            <input
              type="text"
              value={subject}
              onChange={(e) => onChangeSubject(e.target.value)}
              placeholder="e.g. Important Update for {{name}}"
              className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">Email Body Template</label>
              <span className="text-[10px] text-slate-400">Auto-fetches recipient name</span>
            </div>
            <textarea
              rows={9}
              value={body}
              onChange={(e) => onChangeBody(e.target.value)}
              placeholder={`{{dear_name}}\n\nPlease find the attached documents for your records.\n\nBest regards,\nThe Team`}
              className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            />
          </div>
        </div>

        {/* Live Personalization Preview Right Column */}
        <div className="flex flex-col bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-200/60 pb-2.5">
            <div className="flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-brand-600" />
              <span className="text-xs font-bold text-slate-800">Live Recipient Preview</span>
            </div>

            {sampleRows.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500 font-medium">
                  {activePreviewIndex + 1} of {sampleRows.length}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={activePreviewIndex === 0}
                    onClick={() => setActivePreviewIndex((prev) => Math.max(0, prev - 1))}
                    className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 text-slate-600" />
                  </button>
                  <button
                    type="button"
                    disabled={activePreviewIndex >= sampleRows.length - 1}
                    onClick={() => setActivePreviewIndex((prev) => Math.min(sampleRows.length - 1, prev + 1))}
                    className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Email Preview Card */}
          <div className="flex-1 bg-white border border-slate-200/80 rounded-xl p-4 shadow-xs space-y-3 text-xs flex flex-col justify-between">
            <div className="space-y-2">
              <div className="text-[11px] border-b border-slate-100 pb-2 space-y-1 text-slate-600">
                <p>
                  <strong className="text-slate-800 font-semibold">To:</strong>{' '}
                  <span className="font-medium text-slate-900">{currentName}</span> &lt;{currentEmail}&gt;
                </p>
                <p>
                  <strong className="text-slate-800 font-semibold">Subject:</strong>{' '}
                  <span className="font-semibold text-slate-900">{renderedSubject || '(No Subject)'}</span>
                </p>
              </div>

              {/* Rendered Email Body with Highlighted Greeting */}
              <div className="whitespace-pre-wrap font-sans text-slate-700 leading-relaxed pt-1 min-h-[140px]">
                {renderedBody ? (
                  renderedBody
                ) : (
                  <span className="text-slate-400 italic">Email body is empty. Type in the composer to preview.</span>
                )}
              </div>
            </div>

            {/* Attached files badge inside preview */}
            {attachments.length > 0 && (
              <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                <span className="flex items-center gap-1 font-medium text-slate-700">
                  <Paperclip className="w-3.5 h-3.5 text-brand-600" /> {attachments.length} Attached{' '}
                  {attachments.length === 1 ? 'file' : 'files'}
                </span>
                <span className="text-[10px] text-slate-400 truncate max-w-[200px]">
                  {attachments.map((a) => a.originalName).join(', ')}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
