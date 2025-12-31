'use client';

import { motion } from 'framer-motion';
import { useState } from 'react';
import { useOnboardingStore } from '@/store/onboarding-store';
import { scenarios, type IconName } from '@/lib/scenarios';
import { Ear, Zap, Heart, MessageSquare, Handshake, Clock } from 'lucide-react';
import { useRouter } from 'next/navigation';

const iconMap: Record<IconName, React.ReactNode> = {
  Ear: <Ear className="h-5 w-5" />,
  Clock: <Clock className="h-5 w-5" />,
  MessageSquare: <MessageSquare className="h-5 w-5" />,
  Heart: <Heart className="h-5 w-5" />,
  Handshake: <Handshake className="h-5 w-5" />,
  Zap: <Zap className="h-5 w-5" />,
};

interface ScenarioCardProps {
  onComplete?: () => void;
}

export function ScenarioCard({ onComplete }: ScenarioCardProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const { addChoice, calculatePersonality, name, reset } = useOnboardingStore();
  const router = useRouter();
  const currentScenario = scenarios[currentIndex];

  const handleOptionClick = async (optionIndex: number) => {
    if (isProcessing) return;
    
    setIsProcessing(true);
    setSelectedOption(optionIndex);

    const selected = currentScenario.options[optionIndex];
    
    // Record the choice
    addChoice({
      scenarioId: currentScenario.id,
      selectedOption: optionIndex,
      attachmentWeight: selected.attachmentWeight,
      commWeight: selected.commWeight,
    });
    
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    if (currentIndex < scenarios.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setSelectedOption(null);
      setIsProcessing(false);
    } else {
      // All scenarios completed - calculate personality and submit
      const personality = calculatePersonality();
      
      try {
        const response = await fetch('/api/onboarding/complete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name,
            attachment: personality.attachment,
            commStyle: personality.commStyle,
          }),
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.error || 'Failed to complete onboarding');
        }

        // Reset store
        reset();
        
        // Call onComplete if provided (will show syncing screen)
        if (onComplete) {
          onComplete();
        } else {
          // If no onComplete callback, redirect immediately
          router.push('/dashboard');
        }
      } catch (error: any) {
        console.error('Failed to complete onboarding:', error);
        setSelectedOption(null);
        setIsProcessing(false);
        // Reset to last scenario to allow retry
        setCurrentIndex(scenarios.length - 1);
      }
    }
  };


  return (
    <div className="w-full max-w-4xl mx-auto px-2 sm:px-4">
      {/* Progress indicator - stays at top */}
      <div className="text-center space-y-2 pt-2 sm:pt-4 pb-2">
        <p className="text-xs sm:text-sm text-muted-foreground">
          Question {currentIndex + 1} of {scenarios.length}
        </p>
        <div className="w-full max-w-md mx-auto h-2 bg-muted rounded-full overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${((currentIndex + 1) / scenarios.length) * 100}%` }}
            className="h-full bg-[#38BDF8]"
          />
        </div>
      </div>

      {/* Main content with optimized spacing */}
      <div className="space-y-4 sm:space-y-6">
        {/* Instructions */}
        <div className="text-center space-y-1 sm:space-y-2">
          <h2 className="text-lg sm:text-xl md:text-2xl font-bold text-foreground">
            What would you do?
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground px-2 sm:px-4">
            Click on the option that feels right to you
          </p>
        </div>

        {/* Scenario card */}
        <motion.div
          key={currentIndex}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-card border border-border rounded-2xl p-4 sm:p-6 md:p-8 shadow-lg max-w-md mx-auto"
        >
          <p className="text-center text-foreground text-sm sm:text-base md:text-lg leading-relaxed break-words">
            {currentScenario.text}
          </p>
        </motion.div>

        {/* Clickable option cards */}
        <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 px-2 sm:px-4">
          {currentScenario.options.map((option, index) => (
            <motion.button
              key={`option-${currentScenario.id}-${index}-${option.text.substring(0, 20)}`}
              onClick={() => handleOptionClick(index)}
              disabled={isProcessing}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              animate={{
                borderColor:
                  selectedOption === index
                    ? '#38BDF8'
                    : 'var(--border)',
                backgroundColor:
                  selectedOption === index
                    ? 'rgba(56, 189, 248, 0.1)'
                    : 'var(--muted)',
              }}
              className="flex-1 bg-muted border-2 border-dashed border-border rounded-2xl p-4 sm:p-5 md:p-6 text-center min-h-[120px] sm:min-h-[140px] md:min-h-[160px] flex flex-col items-center justify-center gap-3 cursor-pointer transition-all hover:border-[#38BDF8] hover:bg-muted/80 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="text-[#38BDF8]">{iconMap[option.iconName]}</div>
              <p className="text-sm sm:text-base font-medium text-foreground break-words px-2">{option.text}</p>
            </motion.button>
          ))}
        </div>
      </div>
    </div>
  );
}

