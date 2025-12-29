'use client';

import { motion } from 'framer-motion';

export function EngineView() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex items-center justify-center h-full px-4"
    >
      <div className="text-center space-y-4">
        <h2 className="text-3xl font-bold text-foreground">Engine Active</h2>
        <p className="text-muted-foreground">Your relational intelligence dashboard</p>
      </div>
    </motion.div>
  );
}

