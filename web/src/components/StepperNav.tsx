import React from 'react';
import { Check, Lock } from 'lucide-react';

export interface StepInfo {
  number: number;
  id: string;
  label: string;
  completed: boolean;
  unlocked: boolean;
  lockReason?: string;
}

interface StepperNavProps {
  steps: StepInfo[];
  currentStep: number;
  onSelectStep: (stepNumber: number) => void;
}

export const StepperNav: React.FC<StepperNavProps> = ({ steps, currentStep, onSelectStep }) => {
  return (
    <div className="w-full bg-white/90 border-b border-slate-200 backdrop-blur-md px-4 py-3 sticky top-0 z-30 shadow-sm">
      <div className="max-w-7xl mx-auto overflow-x-auto no-scrollbar flex items-center gap-1 sm:gap-2">
        {steps.map((step, idx) => {
          const isCurrent = step.number === currentStep;
          const isCompleted = step.completed;
          const isUnlocked = step.unlocked;

          return (
            <React.Fragment key={step.id}>
              <button
                onClick={() => isUnlocked && onSelectStep(step.number)}
                disabled={!isUnlocked}
                title={!isUnlocked ? step.lockReason || 'Complete previous steps first' : ''}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
                  isCurrent
                    ? 'bg-brand-600 text-white shadow-md ring-2 ring-brand-400'
                    : isCompleted
                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                    : isUnlocked
                    ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                    : 'bg-slate-50 text-slate-400 cursor-not-allowed border border-slate-200/50'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold ${
                    isCurrent
                      ? 'bg-white text-brand-600'
                      : isCompleted
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" /> : !isUnlocked ? <Lock className="w-3 h-3 text-slate-400" /> : step.number}
                </span>
                <span>{step.label}</span>
              </button>
              {idx < steps.length - 1 && (
                <div
                  className={`h-0.5 w-3 sm:w-6 flex-shrink-0 transition-colors ${
                    step.completed ? 'bg-emerald-400' : 'bg-slate-200'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
