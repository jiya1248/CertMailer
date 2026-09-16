import React, { useState } from 'react';
import { FileDropzone } from '../../components/FileDropzone';
import { templateApi } from '../../api';
import { FileCheck, Trash2, ArrowRight } from 'lucide-react';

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
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="glass-panel p-6">
        <h2 className="text-xl font-bold text-slate-900 mb-1">Step 1: Upload Certificate Template</h2>
        <p className="text-sm text-slate-500">
          Upload any blank certificate template (PDF, PNG, or JPG up to 25MB).
        </p>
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
          subtitle="Drag & drop your PDF or PNG/JPG template file here"
          loading={uploading}
        />
      ) : (
        <div className="glass-panel p-6 space-y-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-slate-50/80 rounded-xl border border-slate-200">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
                <FileCheck className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-semibold text-slate-900">{template.original_name}</h4>
                <p className="text-xs text-slate-500">
                  {template.kind} &bull; {template.page_width_pt.toFixed(0)} &times; {template.page_height_pt.toFixed(0)} pt
                  {template.page_count > 1 && ` &bull; ${template.page_count} Pages`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleDelete}
                className="px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50 p-4 text-center">
            <h5 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Template Preview</h5>
            <div className="max-w-xl mx-auto border border-slate-200 rounded-lg overflow-hidden shadow-md bg-white">
              <img
                src={`/api/batches/${batch.id}/template/preview.png?t=${Date.now()}`}
                alt="Template Preview"
                className="w-full h-auto object-contain block"
              />
            </div>
          </div>

          <div className="flex justify-end pt-4">
            <button
              onClick={onNext}
              className="px-6 py-2.5 bg-brand-600 hover:bg-brand-500 text-white rounded-xl font-semibold shadow-lg shadow-brand-600/20 flex items-center gap-2 transition-all"
            >
              <span>Next: Set Name Position</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
