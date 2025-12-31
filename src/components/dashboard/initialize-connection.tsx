'use client';

import { motion } from 'framer-motion';
import { Plus } from 'lucide-react';

interface InitializeConnectionProps {
  onAddConnection: () => void;
}

export function InitializeConnection({ onAddConnection }: InitializeConnectionProps) {
  return (
    <div className="flex items-center justify-center h-full w-full bg-[#1A1412] px-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-lg"
      >
        <div className="bg-[#26201D] border border-[#3D2A1F] rounded-2xl p-8 sm:p-12">
          <div className="flex flex-col items-center text-center space-y-4">
            <motion.div
              animate={{
                scale: [1, 1.1, 1],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className="w-24 h-24 rounded-full bg-primary/20 flex items-center justify-center mb-2"
            >
              <Plus className="h-12 w-12 text-primary" />
            </motion.div>
            <h2 className="text-2xl font-semibold" style={{ color: 'rgba(255, 245, 240, 0.87)' }}>
              Your circle is quiet.
            </h2>
            <p className="text-base" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
              Add a friend or partner to start decoding.
            </p>
            <button
              onClick={onAddConnection}
              className="mt-6 px-8 py-4 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors flex items-center gap-2 text-base font-medium"
            >
              <Plus className="h-5 w-5" />
              Add Connection
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

