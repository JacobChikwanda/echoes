'use client';

import { motion } from 'framer-motion';
import { StaticSignals } from '@/components/static-signals';
import { VoiceIntro } from '@/components/voice-intro';

export function LandingView() {
  return (
    <div className="relative flex flex-col items-center justify-center h-full px-4">
      <StaticSignals />
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="text-center z-10 space-y-4 sm:space-y-6 max-w-2xl w-full"
      >
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-foreground">
          Talk Better. Connect Deeper.
        </h1>
        <p className="text-base sm:text-lg text-muted-foreground leading-relaxed px-4">
          Ever wonder what people are really thinking? Echoes helps you see the
          hidden signals in your chats so you can be a better friend, partner,
          and human.
        </p>
        <VoiceIntro />
      </motion.div>
    </div>
  );
}

