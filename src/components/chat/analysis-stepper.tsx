'use client';

import { motion } from 'framer-motion';
import { CheckCircle2, Loader2, Circle } from 'lucide-react';

interface EngineStatus {
  name: string;
  label: string;
  completed: boolean;
  inProgress?: boolean;
}

interface AnalysisStepperProps {
  engines: EngineStatus[];
  currentEngine?: string;
}

const engineLabels: Record<string, string> = {
  persona: 'Persona Analysis',
  redFlag: 'Red Flags',
  coachingNotes: 'Coaching Notes',
  greenFlag: 'Green Flags',
  opportunity: 'Opportunities',
  timeInsights: 'Time Insights',
  learning: 'Learning',
  vibe: 'Vibe Check',
  goalProgress: 'Goal Progress',
  nextMove: 'Next Move',
  stats: 'Stats & Action',
  audioBriefing: 'Audio Briefing',
};

export function AnalysisStepper({ engines, currentEngine }: AnalysisStepperProps) {
  const totalEngines = engines.length;
  const completedCount = engines.filter(e => e.completed).length;
  const progress = totalEngines > 0 ? (completedCount / totalEngines) * 100 : 0;

  return (
    <div className="w-full space-y-4 p-4 rounded-lg" style={{ backgroundColor: '#26201D', border: '1px solid #3C2A21' }}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold" style={{ color: '#E7DEC8' }}>
          AI Analysis Progress
        </h3>
        <span className="text-xs" style={{ color: '#14B8A6' }}>
          {completedCount} / {totalEngines}
        </span>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: '#1A120B' }}>
        <motion.div
          className="h-full"
          style={{ backgroundColor: '#14B8A6' }}
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        />
      </div>

      {/* Engine List */}
      <div className="space-y-2 max-h-[300px] overflow-y-auto">
        {engines.map((engine, index) => {
          const isCurrent = currentEngine === engine.name;
          const isCompleted = engine.completed;
          const isInProgress = engine.inProgress || isCurrent;

          return (
            <motion.div
              key={engine.name}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.05 }}
              className="flex items-center gap-3 p-2 rounded transition-all"
              style={{
                backgroundColor: isInProgress ? 'rgba(20, 184, 166, 0.1)' : 'transparent',
              }}
            >
              {/* Icon */}
              <div className="flex-shrink-0">
                {isCompleted ? (
                  <CheckCircle2 className="h-4 w-4" style={{ color: '#14B8A6' }} />
                ) : isInProgress ? (
                  <Loader2 className="h-4 w-4 animate-spin" style={{ color: '#14B8A6' }} />
                ) : (
                  <Circle className="h-4 w-4" style={{ color: 'rgba(231, 222, 200, 0.3)' }} />
                )}
              </div>

              {/* Label */}
              <span
                className="text-xs flex-1"
                style={{
                  color: isCompleted
                    ? 'rgba(231, 222, 200, 0.87)'
                    : isInProgress
                    ? '#E7DEC8'
                    : 'rgba(231, 222, 200, 0.4)',
                  fontWeight: isInProgress ? 500 : 400,
                }}
              >
                {engine.label}
              </span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

