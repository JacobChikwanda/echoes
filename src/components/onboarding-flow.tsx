'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useOnboardingStore } from '@/store/onboarding-store';
import { ScenarioCard } from '@/components/scenario-card';
import { useRouter } from 'next/navigation';

export function OnboardingFlow() {
  const [step, setStep] = useState<'name' | 'scenarios' | 'syncing'>('name');
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState('');
  const [isRetaking, setIsRetaking] = useState(false);
  const [existingName, setExistingName] = useState<string | null>(null);
  const { setName: setStoreName } = useOnboardingStore();
  const router = useRouter();

  // Check if user is retaking assessment (already onboarded)
  useEffect(() => {
    const checkIfRetaking = async () => {
      try {
        const response = await fetch('/api/profile/current');
        if (response.ok) {
          const data = await response.json();
          if (data.profile?.onboarded && data.profile?.name) {
            setIsRetaking(true);
            setExistingName(data.profile.name);
            setStoreName(data.profile.name);
            // Skip name step and go straight to scenarios
            setStep('scenarios');
          }
        }
      } catch (error) {
        console.error('Error checking profile:', error);
      }
    };
    checkIfRetaking();
  }, [setStoreName]);

  const handleNameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('Please enter your name');
      return;
    }
    if (name.trim().length < 2) {
      setNameError('Name must be at least 2 characters');
      return;
    }
    setStoreName(name.trim());
    setStep('scenarios');
  };

  if (step === 'name') {
    return (
      <div className="flex items-center justify-center min-h-[60vh] px-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md"
        >
          <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-lg">
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-2 text-center">
              Who is the soul behind these answers?
            </h2>
            <p className="text-sm text-muted-foreground mb-6 text-center">
              Tell us your name to begin the sync
            </p>
          <form onSubmit={handleNameSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="name"
                className="block text-sm font-medium text-foreground mb-2"
              >
                Your name
              </label>
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameError('');
                }}
                placeholder="Enter your name"
                className="w-full px-4 py-3 bg-background border border-border rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[#38BDF8] focus:border-transparent"
                autoFocus
              />
              {nameError && (
                <p className="mt-2 text-sm text-red-500 dark:text-red-400">
                  {nameError}
                </p>
              )}
            </div>
            <button
              type="submit"
              className="w-full py-3 px-4 bg-[#38BDF8] text-white rounded-xl font-semibold hover:bg-[#0EA5E9] transition-colors shadow-sm"
            >
              Continue
            </button>
          </form>
        </div>
        </motion.div>
      </div>
    );
  }

  if (step === 'syncing') {
    return <SyncingScreen />;
  }

  return (
    <ScenarioCard
      onComplete={() => {
        setStep('syncing');
        // Redirect after syncing animation
        setTimeout(() => {
          router.push('/dashboard');
        }, 3000);
      }}
    />
  );
}

function SyncingScreen() {
  const [currentPhrase, setCurrentPhrase] = useState(0);
  
  const phrases = [
    'Analyzing empathy...',
    'Mapping your responses...',
    'Understanding your patterns...',
    'Connecting the dots...',
  ];

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentPhrase((prev) => (prev + 1) % phrases.length);
    }, 1500);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex items-center justify-center min-h-[60vh] px-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="text-center space-y-6 w-full max-w-md"
      >
        <motion.h3
          animate={{
            opacity: [1, 0.7, 1],
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="text-2xl sm:text-3xl font-semibold text-foreground"
        >
          Syncing Soul...
        </motion.h3>
        
        <div className="w-full max-w-sm mx-auto h-3 bg-muted rounded-full overflow-hidden shadow-inner">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: '100%' }}
            transition={{ duration: 2.5, ease: 'easeInOut' }}
            className="h-full bg-[#38BDF8] relative"
          >
            <motion.div
              animate={{
                boxShadow: [
                  '0 0 10px rgba(56, 189, 248, 0.5)',
                  '0 0 20px rgba(56, 189, 248, 0.8)',
                  '0 0 10px rgba(56, 189, 248, 0.5)',
                ],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              className="absolute inset-0"
            />
          </motion.div>
        </div>

        <motion.p
          key={currentPhrase}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.3 }}
          className="text-sm text-muted-foreground"
        >
          {phrases[currentPhrase]}
        </motion.p>
      </motion.div>
    </div>
  );
}

