import React from 'react';

interface StatusBadgeProps {
  status: string;
  type?: 'cert' | 'email' | 'batch';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const s = (status || 'PENDING').toUpperCase();

  let badgeStyle = {
    container: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
    pulse: false,
  };

  if (s === 'GENERATED' || s === 'SENT' || s === 'COMPLETED' || s === 'VERIFIED') {
    badgeStyle = {
      container: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
      dot: 'bg-emerald-500',
      pulse: false,
    };
  } else if (s === 'GENERATING' || s === 'SENDING' || s === 'IN_PROGRESS') {
    badgeStyle = {
      container: 'bg-sky-50 text-sky-700 border-sky-200/80',
      dot: 'bg-sky-500',
      pulse: true,
    };
  } else if (s === 'FAILED' || s === 'REJECTED' || s === 'ERROR') {
    badgeStyle = {
      container: 'bg-rose-50 text-rose-700 border-rose-200/80',
      dot: 'bg-rose-500',
      pulse: false,
    };
  } else if (s === 'SKIPPED') {
    badgeStyle = {
      container: 'bg-amber-50 text-amber-800 border-amber-200/80',
      dot: 'bg-amber-500',
      pulse: false,
    };
  } else if (s === 'PAUSED') {
    badgeStyle = {
      container: 'bg-amber-50 text-amber-800 border-amber-200/80',
      dot: 'bg-amber-500',
      pulse: false,
    };
  } else if (s === 'DRAFT' || s === 'PENDING') {
    badgeStyle = {
      container: 'bg-slate-50 text-slate-600 border-slate-200',
      dot: 'bg-slate-400',
      pulse: false,
    };
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-wide border shadow-2xs ${badgeStyle.container}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${badgeStyle.dot} ${
          badgeStyle.pulse ? 'animate-ping' : ''
        }`}
      />
      <span>{s}</span>
    </span>
  );
};
