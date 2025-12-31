'use client';

interface ConnectionStepperProps {
  currentStep: number;
  totalSteps: number;
  stepLabels: string[];
}

export function ConnectionStepper({ currentStep, totalSteps, stepLabels }: ConnectionStepperProps) {
  return (
    <div className="w-full mb-6">
      <div className="flex items-center justify-between">
        {stepLabels.map((label, index) => {
          const stepNumber = index + 1;
          const isActive = stepNumber === currentStep;
          const isCompleted = stepNumber < currentStep;
          
          return (
            <div key={`step-${label}-${index}`} className="flex items-center flex-1">
              {/* Step Circle */}
              <div className="flex flex-col items-center flex-1">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium transition-all ${
                    isActive
                      ? 'bg-[#14B8A6] text-[#1A120B]'
                      : isCompleted
                      ? 'bg-[#14B8A6]/60 text-[#E7DEC8]'
                      : 'bg-[#3C2A21] text-[#E7DEC8]/40 border border-[#3C2A21]'
                  }`}
                >
                  {isCompleted ? '✓' : stepNumber}
                </div>
                <p
                  className={`text-xs mt-2 text-center max-w-[80px] ${
                    isActive
                      ? 'text-[#E7DEC8] font-medium'
                      : isCompleted
                      ? 'text-[#E7DEC8]/60'
                      : 'text-[#E7DEC8]/40'
                  }`}
                >
                  {label}
                </p>
              </div>
              
              {/* Connector Line */}
              {index < stepLabels.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-2 transition-all ${
                    isCompleted ? 'bg-[#14B8A6]/60' : 'bg-[#3C2A21]'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

