import React, { useState } from 'react';
import { FileDropzone } from '../../components/FileDropzone';
import { templateApi } from '../../api';
import { FileCheck, Trash2, ArrowRight, FileText, Image as ImageIcon } from 'lucide-react';

interface TemplateStepProps {
  batch: any;
  onUpdate: () => void;
  onNext: () => void;
  showToast: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export const TemplateStep: React.FC<TemplateStepProps> = ({ batch, onUpdate, onNext, showToast }) => {
  const [uploading, setUploading] = useState(false);

  const handleDrop = async (files: File[]) => {
    if (files.length === 0) return;
    setUploading(true);
    try {
      await templateApi.upload(batch.id, files[0]);
      showToast('success', 'Template uploaded', 'Certificate template processed successfully.');
      onUpdate();
    } catch (err: any) {
      showToast('error', 'Upload failed', err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    try {
      await templateApi.delete(batch.id);
      showToast('info', 'Template removed');
      onUpdate();
    } catch (err: any) {
      showToast('error', 'Error removing template', err.message);
    }
  };

  const template = batch.template;

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn">
      {/* Step Header */}
      <div className="clean-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-brand-50 text-brand-700 border border-brand-200">
              Step 1 of 10
            </span>
            <span className="text-xs font-semibold text-slate-400">Design Pipeline</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Upload Certificate Template</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Upload your blank certificate design (PDF, PNG, or JPG up to 25MB).
          </p>
        </div>

        {template && (
          <button
            onClick={onNext}
            className="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-xs hover:shadow-sm flex items-center justify-center gap-2 transition-all self-start sm:self-auto"
          >
            <span>Set Name Position</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {!template ? (
        <FileDropzone
          accept={{
            'application/pdf': ['.pdf'],
            'image/png': ['.png'],
            'image/jpeg': ['.jpg', '.jpeg'],
          }}
          maxSizeMB={25}
          onDrop={handleDrop}
          title="Upload Certificate Template"
          subtitle="Drag & drop your PDF or PNG/JPG template file here to begin"
          loading={uploading}
        />
      ) : (
        <div className="clean-card p-5 sm:p-6 space-y-6">
          {/* File Meta Info Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-slate-50/80 rounded-2xl border border-slate-200/80">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200/90 text-emerald-600 flex items-center justify-center flex-shrink-0 shadow-2xs">
                <FileCheck className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-slate-900 text-sm truncate">{template.original_name}</h4>
                <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 font-medium">
                  <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 bg-slate-200/60 rounded text-slate-700">
                    {template.kind}
                  </span>
                  <span>&bull;</span>
                  <span>{template.page_width_pt.toFixed(0)} &times; {template.page_height_pt.toFixed(0)} pt</span>
                  {template.page_count > 1 && (
                    <>
                      <span>&bull;</span>
                      <span>{template.page_count} Pages</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <button
              onClick={handleDelete}
              className="px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-1.5 transition-colors self-start sm:self-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Replace Template</span>
            </button>
          </div>

          {/* Template Visual Preview Container */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/50 p-4 sm:p-6 text-center space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase tracking-wider px-1">
              <span>Rasterized Template Preview</span>
              <span className="text-[11px] font-normal text-slate-400 lowercase">live server render</span>
            </div>
            <div className="max-w-2xl mx-auto border border-slate-200/80 rounded-xl overflow-hidden shadow-md bg-white">
              <img
                src={`/api/batches/${batch.id}/template/preview.png?t=${Date.now()}`}
                alt="Template Preview"
                className="w-full h-auto object-contain block"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
