'use client';

import { motion } from 'framer-motion';
import { X } from 'lucide-react';

interface HowItWorksOverlayProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HowItWorksOverlay({ isOpen, onClose }: HowItWorksOverlayProps) {
  if (!isOpen) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-card border border-border rounded-2xl p-6 sm:p-8 max-w-md mx-4 shadow-xl"
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-foreground">How it Works</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded-lg transition-colors"
            aria-label="Close"
          >
            <X className="h-5 w-5 text-foreground" />
          </button>
        </div>
        <div className="space-y-4 text-muted-foreground">
          <p>
            Echoes reads between the lines of your conversations to show you
            what's really going on.
          </p>
          <p>
            We look for signals like passive aggression, rapport building, and
            emotional alignment to help you connect better.
          </p>
          <p>
            Just chat naturally, and we'll give you gentle nudges to be a
            better friend, partner, and human.
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}

