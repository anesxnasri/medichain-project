import React from 'react';
import { Loader2, ShieldCheck, Clock, CheckCircle2, Circle } from 'lucide-react';

export const BlockchainLoader = ({
  isVisible,
  currentStep,
  steps,
  operationLabel,
  elapsedSeconds,
  isLongRunning
}) => {
  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 z-[10000] bg-slate-900/90 backdrop-blur-sm flex flex-col items-center justify-center text-white px-6">
      <div className="bg-slate-800 border border-teal-500/30 p-8 rounded-2xl shadow-2xl shadow-teal-900/20 max-w-md w-full flex flex-col items-center">
        
        <div className="relative mb-6">
          <div className="absolute inset-0 bg-teal-500/20 blur-xl rounded-full"></div>
          <div className="w-20 h-20 border-4 border-teal-500/20 border-t-teal-500 rounded-full animate-spin"></div>
          <div className="absolute inset-2 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin-reverse"></div>
          <div className="absolute inset-0 flex items-center justify-center">
            <ShieldCheck className="w-8 h-8 text-teal-400" />
          </div>
        </div>

        <h2 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-teal-400 to-emerald-400 mb-2 text-center">
          {operationLabel}
        </h2>

        <div className="flex items-center gap-2 text-slate-400 text-sm font-mono mb-6 bg-slate-900/50 px-3 py-1 rounded-full border border-slate-700">
          <Clock className="w-4 h-4" />
          <span>{elapsedSeconds}s elapsed</span>
        </div>

        <div className="w-full space-y-3">
          {steps.map((step, index) => {
            const isCompleted = index < currentStep;
            const isActive = index === currentStep;

            return (
              <div 
                key={index} 
                className={`flex items-center gap-3 p-3 rounded-lg transition-all duration-300 ${
                  isActive ? 'bg-teal-500/10 border border-teal-500/30' : 'bg-transparent border border-transparent'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                ) : isActive ? (
                  <Loader2 className="w-5 h-5 text-teal-400 animate-spin flex-shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-600 flex-shrink-0" />
                )}
                
                <span className={`text-sm ${
                  isCompleted ? 'text-slate-300' : 
                  isActive ? 'text-teal-300 font-medium' : 
                  'text-slate-500'
                }`}>
                  {step}
                </span>
              </div>
            );
          })}
        </div>

        {isLongRunning && (
          <div className="mt-6 text-orange-400 text-xs text-center animate-pulse">
            Taking longer than expected... Please don't close the page.
          </div>
        )}
      </div>
    </div>
  );
};

export default BlockchainLoader;
