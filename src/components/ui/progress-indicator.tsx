'use client';

import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';

interface ProgressIndicatorProps {
  current: number;
  total: number;
  status: string;
  className?: string;
}

export function ProgressIndicator({
  current,
  total,
  status,
  className = '',
}: ProgressIndicatorProps) {
  const progress = total > 0 ? (current / total) * 100 : 0;

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between text-xs">
        <span className="flex items-center gap-2" style={{ color: '#E7DEC8' }}>
          <Loader2 className="h-3 w-3 animate-spin" style={{ color: '#14B8A6' }} />
          {status}
        </span>
        <span style={{ color: '#ADA29D' }}>
          {current} / {total}
        </span>
      </div>
      <div
        className="w-full h-2 rounded-full overflow-hidden"
        style={{ backgroundColor: '#3C2A21' }}
      >
        <motion.div
          className="h-full"
          style={{ backgroundColor: '#14B8A6' }}
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
        />
      </div>
    </div>
  );
}

