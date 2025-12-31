'use client';

import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';

interface EmptyCircleProps {
  onAddConnection: () => void;
}

export function EmptyCircle({ onAddConnection }: EmptyCircleProps) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex flex-col items-center justify-center h-full p-8"
    >
      <div className="text-center space-y-6 max-w-md">
        <motion.div
          animate={{
            scale: [1, 1.05, 1],
          }}
          transition={{
            duration: 3,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="w-24 h-24 mx-auto rounded-full bg-primary/10 flex items-center justify-center"
        >
          <div className="w-16 h-16 rounded-full bg-primary/20 flex items-center justify-center">
            <Plus className="h-8 w-8 text-primary" />
          </div>
        </motion.div>
        
        <div className="space-y-2">
          <h2 className="text-xl font-semibold" style={{ color: 'rgba(255, 245, 240, 0.87)' }}>
            Your circle is quiet.
          </h2>
          <p className="text-sm" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
            Add a friend or partner to start decoding.
          </p>
        </div>
        <button
          onClick={onAddConnection}
          className="mt-4 px-6 py-3 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-2"
        >
          <Plus className="h-5 w-5" />
          Add Connection
        </button>
      </div>
    </motion.div>
  );
}

