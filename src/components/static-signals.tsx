'use client';

import { Lightbulb, Heart, TrendingUp } from 'lucide-react';

interface SignalCard {
  icon: React.ReactNode;
  text: string;
  position: 'top-left' | 'top-right' | 'bottom';
}

const signals: SignalCard[] = [
  {
    icon: <Lightbulb className="h-6 w-6 text-[#38BDF8]" />,
    text: "You missed a chance to dive deep here.",
    position: 'top-left',
  },
  {
    icon: <Heart className="h-6 w-6 text-[#38BDF8]" />,
    text: "They are feeling a bit ignored. Try this...",
    position: 'top-right',
  },
  {
    icon: <TrendingUp className="h-6 w-6 text-[#38BDF8]" />,
    text: "Rapport Score: 85% - You're doing great!",
    position: 'bottom',
  },
];

export function StaticSignals() {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {signals.map((signal, index) => {
        let positionClasses = '';
        if (signal.position === 'top-left') {
          positionClasses = 'top-20 left-2 sm:top-24 sm:left-8';
        } else if (signal.position === 'top-right') {
          positionClasses = 'top-20 right-2 sm:top-24 sm:right-8';
        } else {
          positionClasses = 'bottom-16 sm:bottom-20 left-1/2 -translate-x-1/2';
        }

        return (
          <div
            key={`signal-${signal.position}-${index}-${signal.text.substring(0, 20)}`}
            className={`absolute ${positionClasses} bg-card border border-border rounded-xl p-3 sm:p-4 shadow-lg w-[160px] sm:w-[200px] sm:max-w-[240px]`}
          >
            <div className="flex items-start gap-2 sm:gap-3">
              <div className="flex-shrink-0 mt-0.5 [&>svg]:drop-shadow-[0_0_8px_rgba(56,189,248,0.4)] dark:[&>svg]:drop-shadow-[0_0_12px_rgba(56,189,248,0.5)]">
                {signal.icon}
              </div>
              <p className="text-xs sm:text-sm text-foreground leading-relaxed">
                {signal.text}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

