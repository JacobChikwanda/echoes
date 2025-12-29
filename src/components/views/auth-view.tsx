'use client';

import { Suspense } from 'react';
import { motion } from 'framer-motion';
import { AuthCard } from '@/components/auth-card';

function AuthCardWrapper() {
  return <AuthCard />;
}

export function AuthView() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex items-center justify-center h-full px-4"
    >
      <Suspense fallback={<div className="text-center">Loading...</div>}>
        <AuthCardWrapper />
      </Suspense>
    </motion.div>
  );
}

