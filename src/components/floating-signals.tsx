'use client';

import { motion } from 'framer-motion';

interface SignalCard {
  title: string;
  description: string;
  x: number;
  y: number;
}

const signals: SignalCard[] = [
  {
    title: 'Passive Aggression',
    description: 'Detect subtle tensions',
    x: -120,
    y: -80,
  },
  {
    title: 'Rapport',
    description: 'Measure connection depth',
    x: 120,
    y: -80,
  },
  {
    title: 'Alignment',
    description: 'Track shared values',
    x: 0,
    y: 100,
  },
];

export function FloatingSignals() {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {signals.map((signal, index) => (
        <motion.div
          key={signal.title}
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{
            opacity: [0.7, 1, 0.7],
            scale: [1, 1.05, 1],
            x: signal.x,
            y: signal.y,
          }}
          transition={{
            duration: 4,
            delay: index * 0.3,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 hidden sm:block"
        >
          <div className="bg-card/90 border border-border rounded-lg p-4 shadow-xl backdrop-blur-sm w-40 sm:w-48">
            <h3 className="font-semibold text-sm text-foreground mb-1">
              {signal.title}
            </h3>
            <p className="text-xs text-muted-foreground">{signal.description}</p>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

