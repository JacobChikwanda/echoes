'use client';

import { motion } from 'framer-motion';
import { X } from 'lucide-react';

interface CoachingNotePopupProps {
  insight: string;
  audioUrl?: string;
  onClose: () => void;
  position?: { x: number; y: number }; // Deprecated - kept for backwards compatibility but ignored
}

export function CoachingNotePopup({ insight, audioUrl, onClose, position }: CoachingNotePopupProps) {
  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/50"
      />
      
      <motion.div
        initial={{ opacity: 0, scale: 0.9, x: '-50%', y: '-50%' }}
        animate={{ opacity: 1, scale: 1, x: '-50%', y: '-50%' }}
        exit={{ opacity: 0, scale: 0.9, x: '-50%', y: '-50%' }}
        transition={{ duration: 0.2 }}
        className="fixed z-50 rounded-lg p-4 shadow-xl max-w-xs w-[calc(100vw-2rem)] max-w-[320px]"
        style={{
          backgroundColor: '#3C2A21',
          border: '1px solid #3D2A1F',
          left: '50%',
          top: '50%',
        }}
      >
        <button
          onClick={onClose}
          className="absolute top-2 right-2 p-1 hover:bg-[#1A120B] rounded transition-colors"
          style={{ color: '#E7DEC8' }}
        >
          <X className="h-4 w-4" />
        </button>

        <div className="pr-6">
          <p className="text-sm leading-relaxed" style={{ color: '#E7DEC8' }}>
            {insight}
          </p>
        </div>
      </motion.div>
    </>
  );
}

