import React, { useState, useEffect } from 'react';
import { FileDropzone } from '../../components/FileDropzone';
import { recipientsApi } from '../../api';
import { SpreadsheetParsedData } from '../../../../server/services/spreadsheet.service';
import { Users, AlertTriangle, ArrowRight, CheckCircle, RefreshCw, Trash2 } from 'lucide-react';

interface RecipientsStepProps {
  batch: any;
  onUpdate: () => void;
  onNext: () => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const RecipientsStep: React.FC<RecipientsStepProps> = ({ batch, onUpdate, onNext, showToast }) => {
  const [uploading, setUploading] = useState(false);
  const [parsedData, setParsedData] = useState<SpreadsheetParsedData | null>(null);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [nameColumn, setNameColumn] = useState<string>('');
  const [emailColumn, setEmailColumn] = useState<string>('');
  const [skipInvalid, setSkipInvalid] = useState(true);
  const [committing, setCommitting] = useState(false);
  const [recipientsList, setRecipientsList] = useState<any[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const fetchRecipients = async () => {
    setLoadingList(true);
    try {
      const data = await recipientsApi.list(batch.id);
      setRecipientsList(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    fetchRecipients();
  }, [batch.id]);

  const handleDrop = async (files: File[]) => {
    if (files.length === 0) return;
    setUploading(true);
    try {
      const data: SpreadsheetParsedData = await recipientsApi.upload(batch.id, files[0]);
      setParsedData(data);
      setSelectedSheet(data.selectedSheet || data.sheetNames[0] || '');
      setNameColumn(data.suggestedNameColumn || data.headers[0] || '');
      setEmailColumn(data.suggestedEmailColumn || data.headers[1] || data.headers[0] || '');
      showToast('info', 'Spreadsheet parsed', `Found ${data.totalRows} rows. Confirm header mappings.`);
    } catch (err: any) {
      showToast('error', 'Spreadsheet error', err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleCommit = async () => {
    if (!parsedData || !nameColumn || !emailColumn) return;
    setCommitting(true);
    try {
      const result = await recipientsApi.commit(batch.id, {
        uploadToken: parsedData.uploadToken,
        sheetName: selectedSheet,
        nameColumn,
        emailColumn,
        skipInvalid,
      });

      showToast('success', 'Recipients committed', `Imported ${result.committedCount} recipients successfully.`);
      setParsedData(null);
      onUpdate();
      fetchRecipients();
    } catch (err: any) {
      showToast('error', 'Commit failed', err.message);
    } finally {
      setCommitting(false);
    }
  };

  const handleDeleteRecipient = async (rid: string) => {
    try {
      await recipientsApi.delete(batch.id, rid);
      showToast('info', 'Recipient removed');
      fetchRecipients();
      onUpdate();
    } catch (err: any) {
      showToast('error', 'Delete error', err.message);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="glass-panel p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Step 3: Ingest Recipient List</h2>
          <p className="text-sm text-slate-500">
            Upload an Excel (.xlsx / .xls) or CSV spreadsheet containing participant names and emails.
          </p>
        </div>
        {recipientsList.length > 0 && !parsedData && (
          <button
            onClick={onNext}
            className="px-5 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-sm font-semibold shadow-lg shadow-brand-600/20 flex items-center gap-2 transition-all"
          >
            <span>Next: Preview Certificate</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {!parsedData ? (
        <div className="space-y-6">
          <FileDropzone
            accept={{
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
              'application/vnd.ms-excel': ['.xls'],
              'text/csv': ['.csv'],
            }}
            maxSizeMB={10}
            onDrop={handleDrop}
            title="Upload Recipient Spreadsheet"
            subtitle="Drag & drop your Excel (.xlsx/.xls) or CSV file here (up to 10MB)"
            loading={uploading}
          />

          {recipientsList.length > 0 && (
            <div className="glass-panel p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-brand-600" />
                  <h3 className="text-base font-bold text-slate-900">
                    Imported Recipients ({recipientsList.length})
                  </h3>
                </div>
                <button
                  onClick={fetchRecipients}
                  className="p-1.5 text-slate-400 hover:text-slate-700 transition-colors"
                  title="Refresh list"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-x-auto max-h-96 rounded-xl border border-slate-200">
                <table className="w-full text-left text-sm text-slate-700">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase border-b border-slate-200 sticky top-0">
                    <tr>
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {recipientsList.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 font-mono text-xs text-slate-400">{r.row_index}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{r.name}</td>
                        <td className="px-4 py-3 font-mono text-slate-600">{r.email}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                            {r.cert_status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => handleDeleteRecipient(r.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Column Mapping & Confirmation Form */
        <div className="glass-panel p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Confirm Column Mappings</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Review header suggestions below and map which columns contain recipient Names and Email addresses.
              </p>
            </div>
            <button
              onClick={() => setParsedData(null)}
              className="text-xs text-slate-500 hover:text-slate-800 transition-colors"
            >
              Cancel Upload
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {parsedData.sheetNames.length > 1 && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Spreadsheet Sheet</label>
                <select
                  value={selectedSheet}
                  onChange={(e) => setSelectedSheet(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                >
                  {parsedData.sheetNames.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Name Column {parsedData.suggestedNameColumn && <span className="text-brand-600 text-xs">(Suggested)</span>}
              </label>
              <select
                value={nameColumn}
                onChange={(e) => setNameColumn(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              >
                {parsedData.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Column {parsedData.suggestedEmailColumn && <span className="text-brand-600 text-xs">(Suggested)</span>}
              </label>
              <select
                value={emailColumn}
                onChange={(e) => setEmailColumn(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
              >
                {parsedData.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Data preview table */}
          <div>
            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Preview Spreadsheet Rows (First 10 of {parsedData.totalRows})
            </h4>
            <div className="overflow-x-auto rounded-xl border border-slate-200 max-h-60">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-500 uppercase border-b border-slate-200">
                  <tr>
                    {parsedData.headers.map((h) => (
                      <th
                        key={h}
                        className={`px-3 py-2 ${
                          h === nameColumn || h === emailColumn ? 'bg-brand-50 text-brand-700 font-bold' : ''
                        }`}
                      >
                        {h} {h === nameColumn ? '(Name)' : h === emailColumn ? '(Email)' : ''}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {parsedData.previewRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/80">
                      {parsedData.headers.map((h) => (
                        <td key={h} className="px-3 py-2 font-mono">
                          {row[h] !== undefined ? String(row[h]) : ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-200">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={skipInvalid}
                onChange={(e) => setSkipInvalid(e.target.checked)}
                className="rounded accent-brand-600"
              />
              <span>Skip invalid rows and commit valid recipients</span>
            </label>

            <button
              onClick={handleCommit}
              disabled={committing || !nameColumn || !emailColumn}
              className="px-6 py-2.5 bg-brand-600 hover:bg-brand-500 disabled:opacity-40 text-white rounded-xl font-semibold shadow-lg shadow-brand-600/20 flex items-center gap-2 transition-all"
            >
              {committing ? (
                <span>Validating & Importing...</span>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>Confirm & Ingest Recipients</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
