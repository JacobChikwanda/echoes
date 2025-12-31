'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

interface ChatMessageProps {
  id: string;
  text: string;
  sender: 'user' | 'other';
  signal?: 'red-flag' | 'missed-dive' | null;
  missedDiveTopic?: string;
  onClick?: () => void;
}

export function ChatMessage({
  id,
  text,
  sender,
  signal,
  missedDiveTopic,
  onClick,
}: ChatMessageProps) {
  const [showMissedDivePopup, setShowMissedDivePopup] = useState(false);

  const isUser = sender === 'user';

  return (
    <div
      className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-4 ${
        signal === 'red-flag' ? 'relative' : ''
      }`}
    >
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className={`relative max-w-[70%] rounded-lg px-4 py-2 ${
          isUser
            ? 'bg-primary text-primary-foreground'
            : 'bg-[#26201D] border border-[#3D2A1F]'
        } ${
          signal === 'red-flag'
            ? 'shadow-[0_0_20px_rgba(239,68,68,0.4)] border-red-500/50'
            : ''
        }`}
        style={{ color: 'rgba(255, 245, 240, 0.87)' }}
        onClick={onClick}
      >
        {signal === 'red-flag' && (
          <span className="absolute -top-2 -left-2 text-xl" role="img" aria-label="Red flag">
            🚩
          </span>
        )}
        <p className="text-sm">{text}</p>
        {signal === 'missed-dive' && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setShowMissedDivePopup(true);
            }}
            className="absolute -right-2 -top-2 text-xl hover:scale-110 transition-transform"
            aria-label="Missed dive"
          >
            🤿
          </button>
        )}
      </motion.div>

      <AnimatePresence>
        {showMissedDivePopup && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: -10 }}
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 bg-[#26201D] border border-[#3D2A1F] rounded-lg p-4 shadow-xl max-w-sm"
          >
            <button
              onClick={() => setShowMissedDivePopup(false)}
              className="absolute top-2 right-2 p-1 hover:bg-[#3D2A1F] rounded"
            >
              <X className="h-4 w-4" style={{ color: 'rgba(255, 245, 240, 0.87)' }} />
            </button>
            <div className="pr-6">
              <h3 className="font-semibold mb-2" style={{ color: 'rgba(255, 245, 240, 0.87)' }}>Missed Dive</h3>
              <p className="text-sm" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
                You missed a hook here. You should have asked about{' '}
                <span className="font-medium" style={{ color: 'rgba(255, 245, 240, 0.87)' }}>
                  {missedDiveTopic || 'this topic'}
                </span>
                .
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

