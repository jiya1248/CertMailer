import React from 'react';
import { Check, Lock, ChevronLeft, ChevronRight } from 'lucide-react';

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
  const currentStepObj = steps.find((s) => s.number === currentStep) || steps[0];
  const completedCount = steps.filter((s) => s.completed).length;

  const prevStep = steps.find((s) => s.number === currentStep - 1 && s.unlocked);
  const nextStep = steps.find((s) => s.number === currentStep + 1 && s.unlocked);

  return (
    <div className="w-full bg-white border-b border-slate-200/80 sticky top-14 sm:top-16 z-30 shadow-2xs overflow-hidden">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5">
        {/* Top Line: Active Step Info & Quick Navigation */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-brand-600 text-white flex items-center justify-center text-xs font-bold shrink-0 shadow-2xs">
              {currentStepObj.number}
            </span>
            <div className="min-w-0 flex items-center gap-2">
              <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                {currentStepObj.label}
              </span>
              <span className="text-xs text-slate-400 font-medium hidden sm:inline">
                &bull; Step {currentStep} of {steps.length}
              </span>
              {currentStepObj.completed && (
                <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.2 rounded-md hidden md:inline-flex items-center gap-1">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                  <span>Done</span>
                </span>
              )}
            </div>
          </div>

          {/* Quick Prev / Next Jump Buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => prevStep && onSelectStep(prevStep.number)}
              disabled={!prevStep}
              className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent transition-all flex items-center gap-1 shadow-2xs"
              title={prevStep ? `Back to ${prevStep.label}` : 'No previous step'}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back</span>
            </button>
            <button
              onClick={() => nextStep && onSelectStep(nextStep.number)}
              disabled={!nextStep}
              className="px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent transition-all flex items-center gap-1 shadow-2xs"
              title={nextStep ? `Next to ${nextStep.label}` : 'Complete current step to proceed'}
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 10-Segment Clean Minimal Stepper Bar: 100% width, ZERO SCROLLBAR */}
        <div className="grid grid-cols-10 gap-1.5 sm:gap-2 mt-2.5 pt-0.5">
          {steps.map((step) => {
            const isCurrent = step.number === currentStep;
            const isCompleted = step.completed;
            const isUnlocked = step.unlocked;

            return (
              <button
                key={step.id}
                onClick={() => isUnlocked && onSelectStep(step.number)}
                disabled={!isUnlocked}
                title={`${step.number}. ${step.label}${
                  !isUnlocked
                    ? ` (${step.lockReason || 'Locked - complete previous step'})`
                    : isCompleted
                    ? ' (Completed)'
                    : ''
                }`}
                className="group relative flex flex-col items-center focus:outline-none select-none transition-transform"
              >
                {/* Segment Bar */}
                <div
                  className={`w-full h-1.5 rounded-full transition-all duration-200 ${
                    isCurrent
                      ? 'bg-brand-600 ring-2 ring-brand-400/40 shadow-xs'
                      : isCompleted
                      ? 'bg-emerald-500'
                      : isUnlocked
                      ? 'bg-slate-200 hover:bg-slate-300'
                      : 'bg-slate-100 cursor-not-allowed'
                  }`}
                />

                {/* Number / Check / Label below */}
                <div className="flex items-center justify-center gap-1 mt-1 w-full">
                  <span
                    className={`text-[10px] font-bold transition-colors ${
                      isCurrent
                        ? 'text-brand-600 font-extrabold'
                        : isCompleted
                        ? 'text-emerald-600'
                        : isUnlocked
                        ? 'text-slate-500 group-hover:text-slate-900'
                        : 'text-slate-300'
                    }`}
                  >
                    {isCompleted ? <Check className="w-3 h-3 stroke-[2.5]" /> : !isUnlocked ? <Lock className="w-2.5 h-2.5 text-slate-300" /> : step.number}
                  </span>
                  <span
                    className={`text-[10px] truncate hidden xl:inline max-w-[65px] ${
                      isCurrent
                        ? 'font-bold text-brand-700'
                        : isCompleted
                        ? 'text-slate-600 font-medium'
                        : isUnlocked
                        ? 'text-slate-400 group-hover:text-slate-700'
                        : 'text-slate-300'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
