'use client';

import { Suspense } from 'react';
import { AuthCard } from '@/components/auth-card';
import { motion } from 'framer-motion';

function LoginContent() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex items-center justify-center h-full px-4 py-8 overflow-y-auto"
    >
      <Suspense fallback={<div className="text-center">Loading...</div>}>
        <AuthCard defaultMode="login" />
      </Suspense>
    </motion.div>
  );
}

export default function LoginPage() {
  return <LoginContent />;
}

