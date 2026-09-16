import React from 'react';

interface StatusBadgeProps {
  status: string;
  type?: 'cert' | 'email' | 'batch';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const s = (status || 'PENDING').toUpperCase();

  let colorClasses = 'bg-slate-100 text-slate-700 border-slate-300';

  if (s === 'GENERATED' || s === 'SENT' || s === 'COMPLETED' || s === 'VERIFIED') {
    colorClasses = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (s === 'GENERATING' || s === 'SENDING' || s === 'IN_PROGRESS') {
    colorClasses = 'bg-sky-50 text-sky-700 border-sky-200 animate-pulse';
  } else if (s === 'FAILED' || s === 'REJECTED' || s === 'ERROR') {
    colorClasses = 'bg-rose-50 text-rose-700 border-rose-200';
  } else if (s === 'SKIPPED') {
    colorClasses = 'bg-amber-50 text-amber-800 border-amber-200';
  } else if (s === 'DRAFT' || s === 'PENDING') {
    colorClasses = 'bg-slate-100 text-slate-700 border-slate-300';
  }

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${colorClasses}`}>
      {s}
    </span>
  );
};
