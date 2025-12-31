'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { AnalysisStepper } from './analysis-stepper';
import { Loader2 } from 'lucide-react';

interface AnalysisModalProps {
  isVisible: boolean;
  engineStatus?: Array<{ name: string; label: string; completed: boolean; inProgress?: boolean }>;
  currentEngine?: string | null;
}

export function AnalysisModal({ isVisible, engineStatus = [], currentEngine }: AnalysisModalProps) {
  if (!isVisible) return null;

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ backgroundColor: '#1A120B' }}
        >
          {/* Full-screen overlay */}
          <div className="absolute inset-0" style={{ backgroundColor: 'rgba(26, 18, 11, 0.95)' }} />
          
          {/* Centered content */}
          <div className="relative z-10 w-full max-w-2xl mx-4">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="w-full"
            >
              {/* Header */}
              <div className="text-center mb-6">
                <div className="flex items-center justify-center gap-3 mb-3">
                  <Loader2 className="h-6 w-6 animate-spin" style={{ color: '#14B8A6' }} />
                  <h2 className="text-xl font-semibold" style={{ color: '#E7DEC8' }}>
                    Analyzing your conversation...
                  </h2>
                </div>
                <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                  AI is processing your messages through 12 analysis engines
                </p>
              </div>

              {/* Stepper Component */}
              {engineStatus.length > 0 ? (
                <AnalysisStepper 
                  engines={engineStatus} 
                  currentEngine={currentEngine || undefined}
                />
              ) : (
                <div className="p-8 rounded-lg" style={{ backgroundColor: '#26201D', border: '1px solid #3C2A21' }}>
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" style={{ color: '#14B8A6' }} />
                    <span className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                      Initializing analysis...
                    </span>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

