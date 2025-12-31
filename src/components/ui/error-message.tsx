'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, X, RefreshCw } from 'lucide-react';
import { useState } from 'react';

interface ErrorMessageProps {
  message: string;
  details?: string;
  onRetry?: () => void;
  onDismiss?: () => void;
  className?: string;
}

export function ErrorMessage({
  message,
  details,
  onRetry,
  onDismiss,
  className = '',
}: ErrorMessageProps) {
  const [showDetails, setShowDetails] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className={`p-4 rounded-lg border ${className}`}
      style={{
        backgroundColor: '#3C2A21',
        borderColor: '#8B4513',
      }}
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="h-5 w-5 flex-shrink-0" style={{ color: '#FF6B6B' }} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium" style={{ color: '#E7DEC8' }}>
            {message}
          </p>
          {details && (
            <button
              onClick={() => setShowDetails(!showDetails)}
              className="text-xs mt-1 underline"
              style={{ color: '#ADA29D' }}
            >
              {showDetails ? 'Hide' : 'Show'} details
            </button>
          )}
          {showDetails && details && (
            <p className="text-xs mt-2" style={{ color: '#ADA29D' }}>
              {details}
            </p>
          )}
          {(onRetry || onDismiss) && (
            <div className="flex items-center gap-2 mt-3">
              {onRetry && (
                <motion.button
                  onClick={onRetry}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors"
                  style={{
                    backgroundColor: '#14B8A6',
                    color: '#1A120B',
                  }}
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </motion.button>
              )}
              {onDismiss && (
                <motion.button
                  onClick={onDismiss}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="p-1.5 rounded transition-colors"
                  style={{ color: '#ADA29D' }}
                  aria-label="Dismiss error"
                >
                  <X className="h-4 w-4" />
                </motion.button>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

