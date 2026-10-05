import React, { useRef } from 'react';
import { Paperclip, File, Trash2, UploadCloud, AlertCircle, FileText, FileSpreadsheet, FileArchive, Image } from 'lucide-react';
import { AttachmentMeta } from '../types';

interface AttachmentUploaderProps {
  attachments: AttachmentMeta[];
  onAddAttachments: (files: File[]) => void;
  onRemoveAttachment: (id: string) => void;
  isUploading?: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function getFileIcon(filename: string) {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(ext || '')) {
    return <Image className="w-4 h-4 text-purple-600" />;
  }
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext || '')) {
    return <FileArchive className="w-4 h-4 text-amber-600" />;
  }
  if (['xls', 'xlsx', 'csv'].includes(ext || '')) {
    return <FileSpreadsheet className="w-4 h-4 text-emerald-600" />;
  }
  if (['pdf', 'doc', 'docx', 'txt'].includes(ext || '')) {
    return <FileText className="w-4 h-4 text-brand-600" />;
  }
  return <File className="w-4 h-4 text-slate-500" />;
}

export const AttachmentUploader: React.FC<AttachmentUploaderProps> = ({
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  isUploading = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onAddAttachments(Array.from(e.target.files));
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddAttachments(Array.from(e.dataTransfer.files));
    }
  };

  const totalSize = attachments.reduce((acc, att) => acc + att.size, 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Paperclip className="w-5 h-5 text-brand-600" />
            Attach Files
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Attach any file (PDF, DOCX, XLSX, Images, ZIP archives, etc.) to accompany every email sent.
          </p>
        </div>
        {attachments.length > 0 && (
          <span className="text-xs font-semibold px-2.5 py-1 bg-slate-100 text-slate-700 rounded-full">
            {attachments.length} {attachments.length === 1 ? 'file' : 'files'} ({formatBytes(totalSize)})
          </span>
        )}
      </div>

      {/* Drag & Drop Area */}
      <div
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className="border-2 border-dashed border-slate-200 hover:border-brand-500 rounded-2xl p-6 text-center bg-slate-50/50 hover:bg-brand-50/20 cursor-pointer transition-all flex flex-col items-center justify-center gap-2 group"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={handleFileChange}
        />
        <div className="w-10 h-10 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center group-hover:scale-110 transition-transform shadow-xs">
          <UploadCloud className="w-5 h-5" />
        </div>
        <div>
          <span className="text-xs font-bold text-slate-800">
            Click to upload or drag & drop files here
          </span>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Supports all file formats (PDF, DOCX, ZIP, PNG, JPG, XLSX, etc. up to 50MB)
          </p>
        </div>
        {isUploading && (
          <span className="text-xs font-semibold text-brand-600 animate-pulse">
            Uploading attachments...
          </span>
        )}
      </div>

      {/* Attached Files List */}
      {attachments.length > 0 && (
        <div className="space-y-2 pt-1">
          <h4 className="text-xs font-bold text-slate-700">Ready to Attach:</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center justify-between p-3 rounded-xl border border-slate-200/80 bg-slate-50/80 hover:bg-white hover:border-slate-300 transition-all shadow-2xs"
              >
                <div className="flex items-center gap-2.5 truncate mr-2">
                  <div className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0 shadow-2xs">
                    {getFileIcon(att.originalName)}
                  </div>
                  <div className="truncate">
                    <p className="text-xs font-semibold text-slate-800 truncate" title={att.originalName}>
                      {att.originalName}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">{formatBytes(att.size)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveAttachment(att.id);
                  }}
                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
                  title="Remove attachment"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
