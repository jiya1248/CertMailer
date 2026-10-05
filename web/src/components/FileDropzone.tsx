import React from 'react';
import { useDropzone, Accept } from 'react-dropzone';
import { UploadCloud, FileText, AlertCircle, ArrowUpCircle } from 'lucide-react';

interface FileDropzoneProps {
  accept: Accept;
  maxSizeMB: number;
  onDrop: (files: File[]) => void;
  title: string;
  subtitle: string;
  loading?: boolean;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  accept,
  maxSizeMB,
  onDrop,
  title,
  subtitle,
  loading = false,
}) => {
  const { getRootProps, getInputProps, isDragActive, fileRejections } = useDropzone({
    accept,
    maxSize: maxSizeMB * 1024 * 1024,
    multiple: false,
    onDrop: (acceptedFiles) => {
      if (acceptedFiles.length > 0) {
        onDrop(acceptedFiles);
      }
    },
  });

  return (
    <div className="w-full">
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center cursor-pointer transition-all duration-200 ${
          isDragActive
            ? 'border-brand-500 bg-brand-50/50 scale-[1.01] shadow-md'
            : 'border-slate-200/90 bg-white hover:border-brand-400 hover:bg-slate-50/60 shadow-xs'
        } ${loading ? 'opacity-60 pointer-events-none' : ''}`}
      >
        <input {...getInputProps()} />
        <div className="w-14 h-14 rounded-2xl bg-brand-50 border border-brand-100 mx-auto flex items-center justify-center text-brand-600 mb-4 shadow-xs transition-transform group-hover:scale-105">
          {loading ? (
            <div className="w-7 h-7 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
          ) : isDragActive ? (
            <ArrowUpCircle className="w-7 h-7 animate-bounce text-brand-600" />
          ) : (
            <UploadCloud className="w-7 h-7" />
          )}
        </div>
        <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-1">{title}</h3>
        <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto mb-5 leading-relaxed">{subtitle}</p>
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs sm:text-sm font-semibold transition-all shadow-xs hover:shadow-sm">
          <FileText className="w-4 h-4" />
          <span>Browse File</span>
        </div>
        <p className="text-[11px] text-slate-400 mt-3 font-medium">
          Maximum file size: {maxSizeMB}MB
        </p>
      </div>

      {fileRejections.length > 0 && (
        <div className="mt-3 p-3 bg-rose-50 border border-rose-200/80 rounded-xl flex items-center gap-2.5 text-rose-700 text-xs">
          <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600" />
          <span>
            Invalid file: {fileRejections[0].errors.map((e) => e.message).join(', ')} (Max size {maxSizeMB}MB)
          </span>
        </div>
      )}
    </div>
  );
};
