'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { Play, Loader2, Headphones, X, AlertCircle } from 'lucide-react';
import { ConnectionGalaxy } from './connection-galaxy';
import { DailyVibeCheck } from './daily-vibe-check';
import { RelationshipCommandCenterSkeleton } from './relationship-command-center-skeleton';

interface RelationshipCommandCenterProps {
  socialStyle: string;
  onAddConnection: () => void;
  userGender?: 'Male' | 'Female';
}

interface Persona {
  id: string;
  name: string;
  energyLevel?: number;
  rapportScore?: number;
}

export function RelationshipCommandCenter({ socialStyle, onAddConnection, userGender }: RelationshipCommandCenterProps) {
  const router = useRouter();
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [globalSummary, setGlobalSummary] = useState<string>('');
  const [globalAudioUrl, setGlobalAudioUrl] = useState<string | null>(null);
  const [isPlayingGlobal, setIsPlayingGlobal] = useState(false);
  const [hasActiveAnalysis, setHasActiveAnalysis] = useState(false);
  const [latestInsightUrl, setLatestInsightUrl] = useState<string | null>(null);
  const [isPlayingInsight, setIsPlayingInsight] = useState(false);

  useEffect(() => {
    fetchPersonas();
    checkActiveAnalysis();
    fetchLatestInsight();
  }, []);

  const fetchLatestInsight = async () => {
    try {
      // Get the first persona with analysis
      const response = await fetch('/api/personas/list');
      if (response.ok) {
        const data = await response.json();
        const personas = data.personas || [];
        
        if (personas.length > 0) {
          // Fetch latest analysis for the first persona
          const persona = personas[0];
          const analysisResponse = await fetch('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ targetPersonaId: persona.id }),
          });
          
          if (analysisResponse.ok) {
            const analysisData = await analysisResponse.json();
            // Check if there's a cached audio URL in the latest analysis
            const historyResponse = await fetch(`/api/personas/${persona.id}/latest-analysis`);
            if (historyResponse.ok) {
              const historyData = await historyResponse.json();
              if (historyData.audioUrl) {
                setLatestInsightUrl(historyData.audioUrl);
              }
            }
          }
        }
      }
    } catch (error) {
      console.error('Error fetching latest insight:', error);
    }
  };

  const fetchPersonas = async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/personas/list');
      if (response.ok) {
        const data = await response.json();
        const personasWithEnergy = await Promise.all(
          (data.personas || []).map(async (persona: any) => {
            // Fetch latest analysis for energy level and rapport score
            try {
              const analysisResponse = await fetch('/api/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ targetPersonaId: persona.id }),
              });
              if (analysisResponse.ok) {
                const analysisData = await analysisResponse.json();
                return {
                  id: persona.id,
                  name: persona.name,
                  energyLevel: analysisData.energyLevel || 50,
                  rapportScore: analysisData.rapportScore || 50,
                };
              }
            } catch (error) {
              console.error('Error fetching analysis for persona:', error);
            }
            return {
              id: persona.id,
              name: persona.name,
              energyLevel: 50,
              rapportScore: 50,
            };
          })
        );
        setPersonas(personasWithEnergy);
      }
    } catch (error) {
      console.error('Error fetching personas:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Listen for persona updates (including deletions)
  useEffect(() => {
    const handlePersonasUpdate = () => {
      fetchPersonas();
    };
    window.addEventListener('personas-updated', handlePersonasUpdate);
    return () => {
      window.removeEventListener('personas-updated', handlePersonasUpdate);
    };
  }, []);

  const checkActiveAnalysis = async () => {
    try {
      const response = await fetch('/api/personas/list');
      if (response.ok) {
        const data = await response.json();
        // Check if user has completed daily vibe check today
        // For now, always show daily vibe checkup - it's useful even with active personas
        // The vibe checkup helps users reflect on their relationships
        setHasActiveAnalysis(false); // Always show daily vibe checkup
      }
    } catch (error) {
      console.error('Error checking active analysis:', error);
      setHasActiveAnalysis(false); // Default to showing vibe checkup on error
    }
  };

  const [globalUpdateStatus, setGlobalUpdateStatus] = useState<{
    available: boolean;
    daysRemaining?: number;
    error?: string;
  }>({ available: false });
  const [showGlobalUpdatePopup, setShowGlobalUpdatePopup] = useState(false);

  const checkGlobalUpdateStatus = async () => {
    try {
      const response = await fetch('/api/global-update');
      if (response.ok) {
        const data = await response.json();
        if (data.error === 'NO_CONNECTIONS') {
          setGlobalUpdateStatus({ available: false, error: 'NO_CONNECTIONS' });
        } else if (data.error === 'TOO_SOON') {
          setGlobalUpdateStatus({ 
            available: false, 
            daysRemaining: data.daysRemaining,
            error: 'TOO_SOON',
          });
        } else {
          setGlobalUpdateStatus({ available: true });
          if (data.audioUrl) {
            setGlobalAudioUrl(data.audioUrl);
          }
        }
      }
    } catch (error) {
      console.error('Error checking global update status:', error);
    }
  };

  useEffect(() => {
    checkGlobalUpdateStatus();
  }, []);

  const fetchGlobalUpdate = async () => {
    // Check if user has connections first
    if (globalUpdateStatus.error === 'NO_CONNECTIONS') {
      setShowGlobalUpdatePopup(true);
      return;
    }

    if (globalUpdateStatus.error === 'TOO_SOON') {
      return; // Don't allow generation if too soon
    }

    setIsPlayingGlobal(true);
    try {
      const response = await fetch('/api/global-update');
      if (response.ok) {
        const data = await response.json();
        
        if (data.error === 'NO_CONNECTIONS') {
          setShowGlobalUpdatePopup(true);
          setIsPlayingGlobal(false);
          return;
        }
        
        if (data.error === 'TOO_SOON') {
          setGlobalUpdateStatus({ 
            available: false, 
            daysRemaining: data.daysRemaining,
            error: 'TOO_SOON',
          });
          setIsPlayingGlobal(false);
          return;
        }
        
        setGlobalSummary(data.summary);
        
        if (data.audioUrl) {
          setGlobalAudioUrl(data.audioUrl);
          const audio = new Audio(data.audioUrl);
          await audio.play();
          audio.onended = () => setIsPlayingGlobal(false);
          // Refresh status after generation
          setTimeout(() => checkGlobalUpdateStatus(), 1000);
        } else {
          setIsPlayingGlobal(false);
        }
      } else {
        setIsPlayingGlobal(false);
      }
    } catch (error) {
      console.error('Error fetching global update:', error);
      setIsPlayingGlobal(false);
    }
  };

  const handleNodeClick = (personaId: string) => {
    router.push(`/chat/${personaId}`);
  };

  const handleVibeCheckResponse = (response: string) => {
    // Response handled, could trigger additional actions
    console.log('Vibe check response:', response);
  };

  if (isLoading) {
    return <RelationshipCommandCenterSkeleton />;
  }

  return (
    <div className="flex flex-col h-full w-full bg-[#1A120B] overflow-hidden">
      {/* Header with Social Style */}
      <div className="flex-shrink-0 p-6 border-b border-[#3C2A21]">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold mb-1" style={{ color: '#E7DEC8' }}>
              Relationship Command Center
            </h1>
            <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
              Your Social Style: <span className="font-semibold" style={{ color: '#14B8A6' }}>{socialStyle}</span>
            </p>
          </div>
          
          <div className="flex items-center gap-2">
            {/* Latest Insight Button */}
            {latestInsightUrl && (
              <button
                onClick={async () => {
                  setIsPlayingInsight(true);
                  try {
                    const audio = new Audio(latestInsightUrl);
                    await audio.play();
                    audio.onended = () => setIsPlayingInsight(false);
                  } catch (error) {
                    console.error('Error playing latest insight:', error);
                    setIsPlayingInsight(false);
                  }
                }}
                disabled={isPlayingInsight}
                className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: '#3C2A21',
                  color: '#E7DEC8',
                  border: '1px solid #14B8A6',
                }}
              >
                {isPlayingInsight ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Playing...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    <span>Listen to Latest Insight</span>
                  </>
                )}
              </button>
            )}
            
            {/* Global Update Button */}
            <button
              onClick={fetchGlobalUpdate}
              disabled={isPlayingGlobal}
              className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
              style={{
                backgroundColor: '#3C2A21',
                color: '#E7DEC8',
                border: '1px solid #14B8A6',
              }}
            >
              {isPlayingGlobal ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Playing...</span>
                </>
              ) : (
                <>
                  <Headphones className="h-4 w-4" />
                  <span>Listen to Global Update</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Connection Galaxy - Left Side */}
        <div className="flex-1 relative">
          {personas.length > 0 ? (
            <ConnectionGalaxy personas={personas} onNodeClick={handleNodeClick} />
          ) : (
            <div className="flex items-center justify-center h-full">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center space-y-4"
              >
                <p className="text-lg" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                  No connections yet
                </p>
                <button
                  onClick={onAddConnection}
                  className="px-6 py-3 rounded-lg font-medium transition-colors"
                  style={{
                    backgroundColor: '#14B8A6',
                    color: '#1A120B',
                  }}
                >
                  Add Your First Connection
                </button>
              </motion.div>
            </div>
          )}
        </div>

        {/* Right Sidebar - Daily Vibe Check & Global Summary */}
        <div className="w-[350px] border-l border-[#3C2A21] overflow-y-auto p-6 space-y-6">
          {/* Daily Vibe Check - Only show if no active analysis */}
          {!hasActiveAnalysis && (
            <DailyVibeCheck
              socialStyle={socialStyle}
              onResponseSelected={handleVibeCheckResponse}
              userGender={userGender}
            />
          )}

          {/* Global Summary */}
          {globalSummary && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 rounded-lg"
              style={{ backgroundColor: '#3C2A21', border: '1px solid #3D2A1F' }}
            >
              <h3 className="text-sm font-semibold mb-2" style={{ color: '#E7DEC8' }}>
                Today's Focus
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
                {globalSummary}
              </p>
            </motion.div>
          )}
        </div>
      </div>

      {/* Global Update Popup */}
      <AnimatePresence>
        {showGlobalUpdatePopup && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowGlobalUpdatePopup(false)}
              className="fixed inset-0 bg-black/50 z-50"
            />
            
            {/* Popup */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="fixed left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md p-6 rounded-lg"
              style={{
                backgroundColor: '#26201D',
                border: '1px solid #3C2A21',
              }}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <AlertCircle className="h-6 w-6" style={{ color: '#14B8A6' }} />
                  <h3 className="text-lg font-semibold" style={{ color: '#E7DEC8' }}>
                    Not Enough Information
                  </h3>
                </div>
                <button
                  onClick={() => setShowGlobalUpdatePopup(false)}
                  className="p-1 rounded-lg hover:bg-[#3C2A21] transition-colors"
                  style={{ color: '#ADA29D' }}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              
              <p className="text-sm mb-6" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
                You need at least one connection to generate a global update. Add a connection to start tracking your relationships and get weekly insights.
              </p>
              
              <div className="flex gap-3">
                <button
                  onClick={() => setShowGlobalUpdatePopup(false)}
                  className="flex-1 px-4 py-2 rounded-lg text-sm transition-colors"
                  style={{
                    backgroundColor: '#3C2A21',
                    color: '#E7DEC8',
                    border: '1px solid #3C2A21',
                  }}
                >
                  Close
                </button>
                <button
                  onClick={() => {
                    setShowGlobalUpdatePopup(false);
                    onAddConnection();
                  }}
                  className="flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                  style={{
                    backgroundColor: '#14B8A6',
                    color: '#1A120B',
                  }}
                >
                  Add Connection
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

