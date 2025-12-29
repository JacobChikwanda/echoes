'use client';

import { motion } from 'framer-motion';
import { OnboardingFlow } from '@/components/onboarding-flow';

export function OnboardingView() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex items-center justify-center h-screen w-full overflow-hidden"
    >
      <div className="w-full max-w-4xl">
        <OnboardingFlow />
      </div>
    </motion.div>
  );
}

