import React, { useState, useEffect } from 'react';
import { FileDropzone } from '../../components/FileDropzone';
import { recipientsApi } from '../../api';
import { SpreadsheetParsedData } from '../../../../server/services/spreadsheet.service';
import { Users, AlertTriangle, ArrowRight, CheckCircle, RefreshCw, Trash2, Plus, X } from 'lucide-react';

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
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [addingRecipient, setAddingRecipient] = useState(false);
  const [importErrors, setImportErrors] = useState<any[]>([]);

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
    setImportErrors([]);
    try {
      const result = await recipientsApi.commit(batch.id, {
        uploadToken: parsedData.uploadToken,
        sheetName: selectedSheet,
        nameColumn,
        emailColumn,
        skipInvalid,
      });

      if (result.skippedCount > 0 && result.errors) {
        setImportErrors(result.errors);
        showToast(
          'info',
          'Recipients imported with skipped rows',
          `Imported ${result.committedCount} recipients. ${result.skippedCount} rows were skipped due to invalid email or missing data.`
        );
      } else {
        setImportErrors([]);
        showToast('success', 'Recipients committed', `Imported ${result.committedCount} recipients successfully.`);
      }

      setParsedData(null);
      onUpdate();
      fetchRecipients();
    } catch (err: any) {
      if (err.data?.errors) {
        setImportErrors(err.data.errors);
      }
      showToast('error', 'Commit failed', err.message);
    } finally {
      setCommitting(false);
    }
  };

  const handleAddRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;
    setAddingRecipient(true);
    try {
      await recipientsApi.create(batch.id, {
        name: newName.trim(),
        email: newEmail.trim(),
      });
      showToast('success', 'Recipient added', `Added ${newName.trim()} successfully.`);
      setNewName('');
      setNewEmail('');
      setShowAddModal(false);
      fetchRecipients();
      onUpdate();
    } catch (err: any) {
      showToast('error', 'Failed to add recipient', err.message);
    } finally {
      setAddingRecipient(false);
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

      {importErrors.length > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-amber-800 font-semibold text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>{importErrors.length} row(s) had issues and were skipped:</span>
            </div>
            <button
              onClick={() => setImportErrors([])}
              className="text-amber-500 hover:text-amber-800 text-xs font-medium"
            >
              Dismiss
            </button>
          </div>
          <div className="max-h-40 overflow-y-auto divide-y divide-amber-100 text-xs text-amber-900">
            {importErrors.map((err: any, i: number) => (
              <div key={i} className="py-1.5 flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold bg-amber-100 px-1.5 py-0.5 rounded text-amber-800">
                  Row {err.rowIndex}
                </span>
                <span className="font-medium">{err.name || '(No name)'}</span>
                <span className="font-mono text-amber-700 bg-white/60 px-1.5 py-0.5 rounded">
                  {err.email || '(No email)'}
                </span>
                <span className="text-amber-600 italic">— {err.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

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
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowAddModal(true)}
                    className="px-3 py-1.5 bg-brand-50 text-brand-700 hover:bg-brand-100 border border-brand-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Recipient</span>
                  </button>
                  <button
                    onClick={fetchRecipients}
                    className="p-1.5 text-slate-400 hover:text-slate-700 transition-colors"
                    title="Refresh list"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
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

      {/* Add Recipient Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-brand-50 flex items-center justify-center text-brand-600 font-bold">
                  <Plus className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900">Add Individual Recipient</h3>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddRecipient} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Recipient Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. John Doe"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="e.g. john@example.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingRecipient || !newName.trim() || !newEmail.trim()}
                  className="px-5 py-2 bg-brand-600 hover:bg-brand-500 disabled:opacity-40 text-white rounded-lg text-sm font-semibold shadow-lg shadow-brand-600/20 flex items-center gap-2 transition-all"
                >
                  {addingRecipient ? 'Adding...' : 'Add Recipient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
