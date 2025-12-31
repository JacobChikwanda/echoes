'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { Flag, CheckCircle, Lightbulb, MessageSquare } from 'lucide-react';

export type InsightType = 'red-flag' | 'green-flag' | 'opportunity' | 'coaching-note';

interface InsightPopupProps {
  type: InsightType;
  insight: string;
  messageId: string;
  onClose: () => void;
  position?: { x: number; y: number }; // Deprecated - kept for backwards compatibility but ignored
  audioUrl?: string;
}

export function InsightPopup({
  type,
  insight,
  messageId,
  onClose,
  position, // Not used - always centered
  audioUrl,
}: InsightPopupProps) {
  const iconMap = {
    'red-flag': { Icon: Flag, color: '#A0522D', label: 'Red Flag' },
    'green-flag': { Icon: CheckCircle, color: '#20B2AA', label: 'Green Flag' },
    'opportunity': { Icon: Lightbulb, color: '#14B8A6', label: 'Opportunity' },
    'coaching-note': { Icon: MessageSquare, color: '#E7DEC8', label: "Coach's Note" },
  };

  const { Icon, color, label } = iconMap[type];

  return (
    <AnimatePresence>
      {/* Backdrop */}
      <motion.div
        key={`backdrop-${messageId}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/50"
      />
      
      <motion.div
        key={`popup-${messageId}`}
        initial={{ opacity: 0, scale: 0.9, x: '-50%', y: '-50%' }}
        animate={{ opacity: 1, scale: 1, x: '-50%', y: '-50%' }}
        exit={{ opacity: 0, scale: 0.9, x: '-50%', y: '-50%' }}
        transition={{ duration: 0.2 }}
        className="fixed z-50 max-w-sm w-[calc(100vw-2rem)] max-w-[320px]"
        style={{
          left: '50%',
          top: '50%',
        }}
      >
        <div
          className="rounded-lg border-2 p-4 shadow-xl"
          style={{
            backgroundColor: '#1A120B', // Deep Espresso
            borderColor: color,
            color: '#E7DEC8', // Cream text
          }}
        >
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <Icon className="h-5 w-5" style={{ color }} />
              <h4 className="font-semibold text-sm" style={{ color: '#E7DEC8' }}>
                {label}
              </h4>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded hover:bg-[#3C2A21] transition-colors"
              style={{ color: '#E7DEC8' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          
          <p className="text-sm leading-relaxed" style={{ color: 'rgba(231, 222, 200, 0.87)' }}>
            {insight}
          </p>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

