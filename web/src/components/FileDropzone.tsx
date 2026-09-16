import React from 'react';
import { useDropzone, Accept } from 'react-dropzone';
import { Upload, FileText, AlertCircle } from 'lucide-react';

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
        className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center cursor-pointer transition-all ${
          isDragActive
            ? 'border-brand-500 bg-brand-500/10 scale-[1.01]'
            : 'border-slate-300 bg-slate-50/80 hover:border-brand-400 hover:bg-brand-50/30'
        } ${loading ? 'opacity-50 pointer-events-none' : ''}`}
      >
        <input {...getInputProps()} />
        <div className="w-16 h-16 rounded-full bg-brand-50 border border-brand-200 mx-auto flex items-center justify-center text-brand-600 mb-4 shadow-sm">
          {loading ? (
            <div className="w-8 h-8 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
          ) : (
            <Upload className="w-8 h-8" />
          )}
        </div>
        <h3 className="text-lg font-semibold text-slate-900 mb-1">{title}</h3>
        <p className="text-sm text-slate-500 max-w-md mx-auto mb-4">{subtitle}</p>
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white rounded-lg text-sm font-medium transition-colors shadow-lg shadow-brand-600/20">
          <FileText className="w-4 h-4" />
          Browse File
        </div>
      </div>

      {fileRejections.length > 0 && (
        <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-700 text-xs">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>
            Invalid file: {fileRejections[0].errors.map((e) => e.message).join(', ')} (Max size {maxSizeMB}MB)
          </span>
        </div>
      )}
    </div>
  );
};
