'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Loader2, Sparkles, Check, History } from 'lucide-react';

interface DailyVibeCheckProps {
  socialStyle: string;
  onResponseSelected: (response: string) => void;
}

interface AnsweredScenario {
  id: string;
  scenarioId: string;
  question: string;
  selectedOption: string;
  optionValue: string;
  audioUrl?: string;
  answeredAt: string;
}

// Onboarding scenarios (from onboarding flow)
const onboardingScenarios = [
  {
    id: 'pressure-test',
    question: "You're exhausted after work. A close friend calls crying. What's your natural move?",
    options: [
      { id: 'a', text: "I'm tired, but I'll listen for 10 minutes.", value: 'secure' },
      { id: 'b', text: "I'll text them later when I have energy.", value: 'avoidant' },
    ],
    source: 'onboarding' as const,
  },
  {
    id: 'silence-test',
    question: "You send a long, heartfelt text. They reply with 'Cool.' How do you react?",
    options: [
      { id: 'a', text: 'Ask if they are okay or if you said something wrong.', value: 'anxious' },
      { id: 'b', text: 'Assume they are busy and put your phone away.', value: 'secure' },
    ],
    source: 'onboarding' as const,
  },
  {
    id: 'conflict-test',
    question: 'A coworker takes credit for your idea in a meeting.',
    options: [
      { id: 'a', text: 'Pull them aside after to clear the air.', value: 'secure' },
      { id: 'b', text: 'Say nothing but stop helping them in the future.', value: 'avoidant' },
    ],
    source: 'onboarding' as const,
  },
];

// Daily vibe check scenarios (new ones)
const dailyScenarios = [
  {
    id: 'read-receipt',
    question: "A friend leaves you on 'Read' for 2 days. How do you feel?",
    options: [
      { id: 'a', text: "No big deal, they're probably busy", value: 'secure' },
      { id: 'b', text: "Worried I said something wrong", value: 'anxious' },
      { id: 'c', text: "Fine, I'll just wait for them to reach out", value: 'avoidant' },
    ],
    source: 'daily' as const,
  },
  {
    id: 'plans-cancelled',
    question: "Plans get cancelled last minute. Your reaction?",
    options: [
      { id: 'a', text: "Let's reschedule, no problem", value: 'secure' },
      { id: 'b', text: "Did I do something to upset them?", value: 'anxious' },
      { id: 'c', text: "Their loss, I'll find something else to do", value: 'avoidant' },
    ],
    source: 'daily' as const,
  },
  {
    id: 'compliment',
    question: "Someone gives you a genuine compliment. You...",
    options: [
      { id: 'a', text: "Accept it graciously and return the kindness", value: 'secure' },
      { id: 'b', text: "Feel a bit awkward but appreciate it", value: 'anxious' },
      { id: 'c', text: "Brush it off or deflect", value: 'avoidant' },
    ],
    source: 'daily' as const,
  },
  {
    id: 'group-invite',
    question: "You're invited to a group hangout with people you don't know well. You...",
    options: [
      { id: 'a', text: "Go and try to connect with new people", value: 'secure' },
      { id: 'b', text: "Feel nervous but go anyway", value: 'anxious' },
      { id: 'c', text: "Politely decline and suggest a smaller meetup", value: 'avoidant' },
    ],
    source: 'daily' as const,
  },
  {
    id: 'misunderstanding',
    question: "A friend seems upset but won't tell you why. You...",
    options: [
      { id: 'a', text: "Give them space and let them come to you", value: 'secure' },
      { id: 'b', text: "Keep asking until they open up", value: 'anxious' },
      { id: 'c', text: "Assume it's not about you and move on", value: 'avoidant' },
    ],
    source: 'daily' as const,
  },
];

// Combine all scenarios - prioritize onboarding ones first if not answered
const allScenarios = [...onboardingScenarios, ...dailyScenarios];

// Get next unanswered scenario - prioritize onboarding scenarios first
function getNextUnansweredScenario(answeredScenarioIds: string[], personalizedScenarios: typeof allScenarios[0][] = []) {
  // First, try to find an unanswered onboarding scenario
  const unansweredOnboarding = onboardingScenarios.find(
    (s) => !answeredScenarioIds.includes(s.id)
  );
  if (unansweredOnboarding) {
    return unansweredOnboarding;
  }
  
  // Then try daily scenarios
  const unansweredDaily = dailyScenarios.find(
    (s) => !answeredScenarioIds.includes(s.id)
  );
  if (unansweredDaily) {
    return unansweredDaily;
  }
  
  // Then try personalized scenarios
  if (personalizedScenarios.length > 0) {
    const unansweredPersonalized = personalizedScenarios.find(
      (s) => !answeredScenarioIds.includes(s.id)
    );
    if (unansweredPersonalized) {
      return unansweredPersonalized;
    }
  }
  
  // If all answered, return null (will show message)
  return null;
}

interface DailyVibeCheckProps {
  socialStyle: string;
  onResponseSelected: (response: string) => void;
  userGender?: 'Male' | 'Female';
}

export function DailyVibeCheck({ socialStyle, onResponseSelected, userGender }: DailyVibeCheckProps) {
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [dailyAudioUrl, setDailyAudioUrl] = useState<string | null>(null);
  const [answeredScenarios, setAnsweredScenarios] = useState<AnsweredScenario[]>([]);
  const [currentScenario, setCurrentScenario] = useState<typeof allScenarios[0] | null>(null);
  const [showAnswered, setShowAnswered] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [audioGenerated, setAudioGenerated] = useState(false);
  const [personalizedScenarios, setPersonalizedScenarios] = useState<typeof allScenarios[0][]>([]);
  const [isGeneratingPersonalized, setIsGeneratingPersonalized] = useState(false);
  const [hasAnsweredToday, setHasAnsweredToday] = useState(false);
  const [todayResponse, setTodayResponse] = useState<any>(null);
  const [isGeneratingDailyAudio, setIsGeneratingDailyAudio] = useState(false);
  const hasTriedGeneratingRef = useRef(false);

  useEffect(() => {
    fetchAnsweredScenarios();
  }, []);

  const fetchAnsweredScenarios = async () => {
    setIsLoading(true);
    try {
      // First check daily status
      const statusResponse = await fetch('/api/vibe-check/daily-status');
      if (statusResponse.ok) {
        const statusData = await statusResponse.json();
        setHasAnsweredToday(statusData.hasAnsweredToday || false);
        setTodayResponse(statusData.todayResponse || null);
        
        if (statusData.todayResponse?.audioUrl) {
          setDailyAudioUrl(statusData.todayResponse.audioUrl);
        }
      }

      const response = await fetch('/api/vibe-check/responses');
      if (response.ok) {
        const data = await response.json();
        const responses = data.responses || [];
        setAnsweredScenarios(responses);
        
        // Auto-expand insights if we have answered scenarios
        if (responses.length > 0) {
          setShowAnswered(true);
        }
        
        // Get answered scenario IDs
        let answeredIds = responses.map((r: AnsweredScenario) => r.scenarioId);
        
        // If user completed onboarding, mark onboarding scenarios as answered
        // (They were answered during onboarding but not stored in VibeCheckResponse)
        if (data.onboardingCompleted) {
          const onboardingIds = ['pressure-test', 'silence-test', 'conflict-test'];
          answeredIds = [...answeredIds, ...onboardingIds];
        }
        
        // Only show next scenario if user hasn't answered today
        if (!data.hasAnsweredToday) {
          // Get next unanswered scenario (including personalized ones)
          const nextScenario = getNextUnansweredScenario(answeredIds, personalizedScenarios);
          setCurrentScenario(nextScenario);
          
          // If no more scenarios and we haven't generated personalized ones yet, try to get them
          if (!nextScenario && personalizedScenarios.length === 0 && !isGeneratingPersonalized) {
            setTimeout(() => {
              generatePersonalizedScenarios();
            }, 1000);
          }
        } else {
          // User already answered today - don't show new question
          setCurrentScenario(null);
        }
      }
    } catch (error) {
      console.error('Error fetching answered scenarios:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOptionClick = async (option: { id: string; text: string; value: string }) => {
    if (!currentScenario) return;
    
    setSelectedOption(option.id);
    setIsPlaying(false); // Don't auto-play
    setAudioGenerated(false);

    try {
      // Save response to database first (without audio)
      const saveResponse = await fetch('/api/vibe-check/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioId: currentScenario.id,
          question: currentScenario.question,
          selectedOption: option.text,
          optionValue: option.value,
        }),
      });

      if (saveResponse.ok) {
        // Don't generate individual audio - we'll generate daily audio instead
        // generateAudio(option, currentScenario);
        
        // Refresh answered scenarios (will hide question since answered today)
        setTimeout(() => {
          fetchAnsweredScenarios();
          setSelectedOption(null);
        }, 500);
        
        onResponseSelected(option.value);
      }
    } catch (error) {
      console.error('Error saving response:', error);
    }
  };

  const generateAudio = async (
    option: { id: string; text: string; value: string },
    scenario: typeof allScenarios[0]
  ) => {
    try {
      const response = await fetch('/api/vibe-check/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          socialStyle,
          scenario: scenario.question,
          selectedOption: option.text,
          optionValue: option.value,
          voiceGender: userGender || 'Female', // Use user's gender preference
        }),
      });

      if (response.ok) {
        const audioUrlHeader = response.headers.get('X-Audio-Url');
        if (audioUrlHeader) {
          setAudioUrl(audioUrlHeader);
          setAudioGenerated(true);
          
          // Update saved response with audio URL
          await fetch('/api/vibe-check/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              scenarioId: scenario.id,
              question: scenario.question,
              selectedOption: option.text,
              optionValue: option.value,
              audioUrl: audioUrlHeader,
            }),
          });
        }
      }
    } catch (error) {
      console.error('Error generating audio:', error);
    }
  };

  const handlePlayAudio = async (audioUrl: string) => {
    try {
      if (!audioUrl) {
        console.error('No audio URL provided');
        return;
      }
      const audio = new Audio(audioUrl);
      audio.onerror = (e) => {
        console.error('Audio playback error:', e);
      };
      await audio.play();
    } catch (error) {
      console.error('Error playing audio:', error);
    }
  };

  const generatePersonalizedScenarios = async () => {
    if (hasTriedGeneratingRef.current) return;
    hasTriedGeneratingRef.current = true;
    setIsGeneratingPersonalized(true);
    try {
      const response = await fetch('/api/vibe-check/generate-personalized');
      if (response.ok) {
        const data = await response.json();
        if (data.scenarios && data.scenarios.length > 0) {
          setPersonalizedScenarios(data.scenarios);
          // Set the first personalized scenario as current
          setCurrentScenario(data.scenarios[0]);
        }
      }
    } catch (error) {
      console.error('Error generating personalized scenarios:', error);
    } finally {
      setIsGeneratingPersonalized(false);
    }
  };

  // If all scenarios are answered, show them in the "Previously Answered" section
  // and try to generate personalized scenarios
  useEffect(() => {
    if (!currentScenario && !isLoading && answeredScenarios.length > 0) {
      // Auto-expand the "Previously Answered" section when all scenarios are done
      setShowAnswered(true);
      
      // Try to generate personalized scenarios based on chat history
      if (personalizedScenarios.length === 0 && !isGeneratingPersonalized) {
        generatePersonalizedScenarios();
      }
    }
  }, [currentScenario, isLoading, answeredScenarios.length, personalizedScenarios.length, isGeneratingPersonalized]);

  // Early return must come AFTER all hooks
  if (isLoading) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-6 rounded-lg"
        style={{ backgroundColor: '#3C2A21', border: '1px solid #3D2A1F' }}
      >
        <Loader2 className="h-5 w-5 animate-spin mx-auto" style={{ color: '#14B8A6' }} />
      </motion.div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Current Scenario */}
      {currentScenario && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 rounded-lg"
          style={{ backgroundColor: '#3C2A21', border: '1px solid #3D2A1F' }}
        >
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="h-5 w-5" style={{ color: '#14B8A6' }} />
            <h3 className="text-lg font-semibold" style={{ color: '#E7DEC8' }}>
              Daily Vibe Check
            </h3>
          </div>

          <p className="text-sm mb-4" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
            {currentScenario.question}
          </p>

          <div className="space-y-2">
            {currentScenario.options.map((option) => (
              <motion.button
                key={option.id}
                onClick={() => handleOptionClick(option)}
                disabled={isPlaying || selectedOption !== null}
                whileHover={{ scale: selectedOption === null ? 1.02 : 1 }}
                whileTap={{ scale: 0.98 }}
                className={`w-full p-3 rounded-lg text-left transition-all ${
                  selectedOption === option.id
                    ? 'border-2'
                    : 'border border-[#3D2A1F]'
                }`}
                style={{
                  backgroundColor: selectedOption === option.id ? '#14B8A6' : '#1A120B',
                  borderColor: selectedOption === option.id ? '#14B8A6' : '#3D2A1F',
                  color: selectedOption === option.id ? '#1A120B' : '#E7DEC8',
                  opacity: isPlaying && selectedOption !== option.id ? 0.5 : 1,
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm">{option.text}</span>
                  {selectedOption === option.id && isPlaying && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                </div>
              </motion.button>
            ))}
          </div>

          {selectedOption && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-4 space-y-2"
            >
              {!audioGenerated && (
                <div className="text-xs text-center" style={{ color: 'rgba(231, 222, 200, 0.5)' }}>
                  <Loader2 className="h-3 w-3 inline animate-spin mr-2" />
                  Generating explanation...
                </div>
              )}
              {audioUrl && audioGenerated && (
                <button
                  onClick={() => handlePlayAudio(audioUrl)}
                  className="w-full p-3 rounded-lg text-xs flex items-center justify-center gap-2 transition-colors"
                  style={{
                    backgroundColor: '#14B8A6',
                    color: '#1A120B',
                  }}
                >
                  <Play className="h-4 w-4" />
                  Listen to what this says about your social style
                </button>
              )}
            </motion.div>
          )}
        </motion.div>
      )}

      {/* Today's Answer Summary - Show if user answered today */}
      {hasAnsweredToday && todayResponse && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 rounded-lg"
          style={{ backgroundColor: '#3C2A21', border: '1px solid #3D2A1F' }}
        >
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="h-5 w-5" style={{ color: '#14B8A6' }} />
            <h3 className="text-lg font-semibold" style={{ color: '#E7DEC8' }}>
              Today's Vibe Check
            </h3>
          </div>
          
          <div className="space-y-3">
            <div className="p-3 rounded-lg" style={{ backgroundColor: '#1A120B', border: '1px solid #3D2A1F' }}>
              <p className="text-sm mb-2" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
                {todayResponse.question}
              </p>
              <p className="text-xs" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                You chose: <span style={{ color: '#14B8A6' }}>{todayResponse.selectedOption}</span>
              </p>
            </div>

            {/* Daily Audio Button */}
            <div className="space-y-2">
              {!dailyAudioUrl && !isGeneratingDailyAudio && (
                <button
                  onClick={async () => {
                    setIsGeneratingDailyAudio(true);
                    try {
                      const response = await fetch('/api/vibe-check/daily-audio', {
                        method: 'POST',
                      });
                      if (response.ok) {
                        const data = await response.json();
                        setDailyAudioUrl(data.audioUrl);
                      } else {
                        const error = await response.json();
                        alert(error.error || 'Failed to generate daily audio');
                      }
                    } catch (error) {
                      console.error('Error generating daily audio:', error);
                      alert('Failed to generate daily audio');
                    } finally {
                      setIsGeneratingDailyAudio(false);
                    }
                  }}
                  className="w-full p-3 rounded-lg text-sm flex items-center justify-center gap-2 transition-colors"
                  style={{
                    backgroundColor: '#14B8A6',
                    color: '#1A120B',
                  }}
                >
                  <Play className="h-4 w-4" />
                  Generate Today's Summary Audio
                </button>
              )}
              
              {isGeneratingDailyAudio && (
                <div className="w-full p-3 rounded-lg text-sm flex items-center justify-center gap-2" style={{ backgroundColor: '#1A120B' }}>
                  <Loader2 className="h-4 w-4 animate-spin" style={{ color: '#14B8A6' }} />
                  <span style={{ color: 'rgba(231, 222, 200, 0.8)' }}>Generating audio...</span>
                </div>
              )}
              
              {dailyAudioUrl && (
                <button
                  onClick={() => handlePlayAudio(dailyAudioUrl)}
                  className="w-full p-3 rounded-lg text-sm flex items-center justify-center gap-2 transition-colors"
                  style={{
                    backgroundColor: '#14B8A6',
                    color: '#1A120B',
                  }}
                >
                  <Play className="h-4 w-4" />
                  Listen to Today's Summary
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* All Caught Up Message - Only show if no current scenario and no personalized scenarios and not answered today */}
      {!currentScenario && !isGeneratingPersonalized && personalizedScenarios.length === 0 && !hasAnsweredToday && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 rounded-lg"
          style={{ backgroundColor: '#3C2A21', border: '1px solid #3D2A1F' }}
        >
          <div className="text-center space-y-2">
            <Sparkles className="h-8 w-8 mx-auto" style={{ color: '#14B8A6' }} />
            <h3 className="text-lg font-semibold" style={{ color: '#E7DEC8' }}>
              All caught up!
            </h3>
            <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
              {isGeneratingPersonalized 
                ? 'Generating personalized insights from your chats...'
                : 'Check your insights below or we\'ll generate personalized scenarios based on your chats.'}
            </p>
          </div>
        </motion.div>
      )}

      {/* Generating Personalized Scenarios */}
      {isGeneratingPersonalized && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 rounded-lg"
          style={{ backgroundColor: '#3C2A21', border: '1px solid #3D2A1F' }}
        >
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin" style={{ color: '#14B8A6' }} />
            <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
              Analyzing your chats to create personalized insights...
            </p>
          </div>
        </motion.div>
      )}

      {/* Previously Answered Section - Always show if there are answered scenarios */}
      {answeredScenarios.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 rounded-lg"
          style={{ backgroundColor: '#3C2A21', border: '1px solid #3D2A1F' }}
        >
          <button
            onClick={() => setShowAnswered(!showAnswered)}
            className="flex items-center justify-between mb-4 w-full hover:opacity-80 transition-opacity"
          >
            <div className="flex items-center gap-2">
              <History className="h-5 w-5" style={{ color: '#14B8A6' }} />
              <h3 className="text-lg font-semibold" style={{ color: '#E7DEC8' }}>
                Your Insights ({answeredScenarios.length})
              </h3>
            </div>
            <span className="text-xs" style={{ color: 'rgba(231, 222, 200, 0.5)' }}>
              {showAnswered ? 'Hide' : 'Show'}
            </span>
          </button>

          <AnimatePresence>
            {(showAnswered || !currentScenario) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-3"
              >
                {answeredScenarios.map((answered) => (
                  <div
                    key={answered.id}
                    className="p-3 rounded-lg"
                    style={{ backgroundColor: '#1A120B', border: '1px solid #3D2A1F' }}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <p className="text-xs font-medium" style={{ color: '#E7DEC8' }}>
                        {answered.question}
                      </p>
                      <Check className="h-4 w-4 flex-shrink-0" style={{ color: '#14B8A6' }} />
                    </div>
                    <p className="text-xs mb-2" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                      You chose: {answered.selectedOption}
                    </p>
                    {answered.audioUrl && (
                      <button
                        onClick={() => handlePlayAudio(answered.audioUrl!)}
                        className="flex items-center gap-2 text-xs transition-colors"
                        style={{ color: '#14B8A6' }}
                      >
                        <Play className="h-3 w-3" />
                        <span>Replay explanation</span>
                      </button>
                    )}
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
}

