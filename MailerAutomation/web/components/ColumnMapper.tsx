import React from 'react';
import { Mail, User, CheckCircle2, AlertCircle } from 'lucide-react';

interface ColumnMapperProps {
  columns: string[];
  emailColumn: string;
  nameColumn: string;
  greetingPrefix: string;
  onChangeEmailColumn: (col: string) => void;
  onChangeNameColumn: (col: string) => void;
  onChangeGreetingPrefix: (prefix: string) => void;
  sampleRows: Record<string, any>[];
  totalRecipients: number;
}

export const ColumnMapper: React.FC<ColumnMapperProps> = ({
  columns,
  emailColumn,
  nameColumn,
  greetingPrefix,
  onChangeEmailColumn,
  onChangeNameColumn,
  onChangeGreetingPrefix,
  sampleRows,
  totalRecipients,
}) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-6">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <User className="w-5 h-5 text-brand-600" />
            Recipient Column Mapping & Personalization
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Select the columns in your file that represent recipient names and email addresses.
          </p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 bg-brand-50 text-brand-700 border border-brand-200/60 rounded-full">
          {totalRecipients} Contacts Loaded
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Email Column Selection */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-brand-600" />
              Email Column <span className="text-rose-500">*</span>
            </span>
            {emailColumn && (
              <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Selected
              </span>
            )}
          </label>
          <select
            value={emailColumn}
            onChange={(e) => onChangeEmailColumn(e.target.value)}
            className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
          >
            <option value="">-- Choose Email Column --</option>
            {columns.map((col) => (
              <option key={col} value={col}>
                {col}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-400">Where personalized emails will be sent.</p>
        </div>

        {/* Name Column Selection */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-brand-600" />
              Name Column <span className="text-rose-500">*</span>
            </span>
            {nameColumn && (
              <span className="text-[10px] text-emerald-600 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Selected
              </span>
            )}
          </label>
          <select
            value={nameColumn}
            onChange={(e) => onChangeNameColumn(e.target.value)}
            className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
          >
            <option value="">-- Choose Name Column --</option>
            {columns.map((col) => (
              <option key={col} value={col}>
                {col}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-slate-400">Used for automatically adding their name.</p>
        </div>

        {/* Greeting Prefix */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">Greeting Prefix</label>
          <select
            value={greetingPrefix}
            onChange={(e) => onChangeGreetingPrefix(e.target.value)}
            className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
          >
            <option value="Dear">Dear (e.g. "Dear John,")</option>
            <option value="Hi">Hi (e.g. "Hi John,")</option>
            <option value="Hello">Hello (e.g. "Hello John,")</option>
            <option value="Respected">Respected (e.g. "Respected John,")</option>
            <option value="Warm Greetings">Warm Greetings (e.g. "Warm Greetings John,")</option>
          </select>
          <p className="text-[11px] text-slate-400">Applied when using the {"{{dear_name}}"} placeholder.</p>
        </div>
      </div>

      {/* Sample Mapping Preview */}
      {sampleRows.length > 0 && (
        <div className="pt-2">
          <h4 className="text-xs font-bold text-slate-700 mb-2">Live Recipient Data Preview (First 5 Rows)</h4>
          <div className="overflow-x-auto rounded-xl border border-slate-200/70 bg-slate-50/50">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 text-slate-700 font-semibold border-b border-slate-200/70">
                <tr>
                  <th className="px-3.5 py-2">#</th>
                  <th className="px-3.5 py-2">Mapped Name</th>
                  <th className="px-3.5 py-2">Mapped Email</th>
                  <th className="px-3.5 py-2">Generated Greeting Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 bg-white">
                {sampleRows.map((row, idx) => {
                  const nameVal = nameColumn ? row[nameColumn] || '' : '—';
                  const emailVal = emailColumn ? row[emailColumn] || '' : '—';
                  const greetingVal = nameVal && nameVal !== '—' ? `${greetingPrefix} ${nameVal},` : `${greetingPrefix} Colleague,`;
                  const hasEmail = emailVal && emailVal.includes('@');

                  return (
                    <tr key={idx} className="hover:bg-slate-50/80">
                      <td className="px-3.5 py-2 font-mono text-slate-400 text-[11px]">{idx + 1}</td>
                      <td className="px-3.5 py-2 font-medium text-slate-800">{nameVal || <span className="text-slate-400 italic">Empty</span>}</td>
                      <td className="px-3.5 py-2">
                        {hasEmail ? (
                          <span className="text-brand-700 font-mono text-[11px]">{emailVal}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-600 text-[11px]">
                            <AlertCircle className="w-3 h-3" /> Invalid email
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2 font-serif italic text-slate-600">{greetingVal}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
