'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, Clock, Heart, Play, Loader2, TrendingUp, Info, Target, MessageSquare, Brain, Sparkles } from 'lucide-react';
import { ActionPlan } from './action-plan';
import { IntelligenceLegend, TagType } from './intelligence-legend';
import { InsightPopup } from './insight-popup';
import { AudioPlayer } from '@/components/ui/audio-player';

interface VibeDashboardProps {
  personaId: string;
  personaName: string;
  goal: string | null;
  messages: Array<{
    id: string;
    text: string;
    sender: 'user' | string;
    createdAt: Date;
    signal?: 'red-flag' | 'missed-dive' | null;
    tagType?: 'red-flag' | 'green-flag' | 'opportunity' | 'coaching-note';
    isFromUser?: boolean;
  }>;
  onTagClick?: (tagType: TagType, messageId: string) => void;
  onAnalysisRefresh?: () => void;
}

export function VibeDashboard({ personaId, personaName, goal, messages, onTagClick, onAnalysisRefresh }: VibeDashboardProps) {
  const [vibeSummary, setVibeSummary] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [analysisStatus, setAnalysisStatus] = useState<'idle' | 'analyzing' | 'generating-audio' | 'complete'>('idle');
  const [analysisProgress, setAnalysisProgress] = useState<{
    progress: number;
    messagesAnalyzed: number;
    totalMessages: number;
    status: string;
  } | null>(null);
  const [energyLevel, setEnergyLevel] = useState(50);
  const [warmthLevel, setWarmthLevel] = useState(50);
  const [nextLikelyMove, setNextLikelyMove] = useState<string>('');
  const [actionPlan, setActionPlan] = useState<{
    tacticalMove?: string;
    energyAdjustment?: string;
    goalProgress?: string;
    nextSteps?: any[];
    obstacles?: any[];
    nextMoveDetails?: any;
    strategicOptions?: any[];
    riskAssessment?: any;
  } | null>(null);
  const [successRate, setSuccessRate] = useState<number | undefined>();
  const [growthRate, setGrowthRate] = useState<number | undefined>();
  const [goalProgress, setGoalProgress] = useState(0);
  const [dailyBriefingUrl, setDailyBriefingUrl] = useState<string | null>(null);
  const [responseGap, setResponseGap] = useState<{
    userAvg: number;
    partnerAvg: number;
    consistency: string;
  } | null>(null);
  const [tagCounts, setTagCounts] = useState({
    redFlags: 0,
    greenFlags: 0,
    opportunities: 0,
    coachingNotes: 0,
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [isGeneratingShare, setIsGeneratingShare] = useState(false);
  const [copied, setCopied] = useState(false);
  
  // Track current message index for each tag type (for cycling)
  const [currentTagIndices, setCurrentTagIndices] = useState<Map<TagType, number>>(new Map());
  
  // Popup states
  const [showVibePopup, setShowVibePopup] = useState(false);
  const [showEnergyPopup, setShowEnergyPopup] = useState(false);
  const [showWarmthPopup, setShowWarmthPopup] = useState(false);
  const [showTimingPopup, setShowTimingPopup] = useState(false);
  const [showGoalPopup, setShowGoalPopup] = useState(false);
  const [showNextMovePopup, setShowNextMovePopup] = useState(false);
  const [showActionPlanPopup, setShowActionPlanPopup] = useState(false);
  const [showConsistencyPopup, setShowConsistencyPopup] = useState(false);
  const [showPersonalityPopup, setShowPersonalityPopup] = useState(false);
  const [personalitySnapshot, setPersonalitySnapshot] = useState<{
    communicationStyle?: string;
    emotionalPatterns?: string;
    interests?: string[];
    responsePatterns?: string;
    keyLearnings?: any[];
    communicationPreferences?: any;
    emotionalProfile?: any;
    timeInsights?: any;
    vibe?: any;
    vibeTrend?: any;
    vibeInsights?: any[];
    vibeRecommendation?: any;
  } | null>(null);

  const fetchVibeSummaryRef = useRef<Promise<void> | null>(null);
  const analysisRequestRef = useRef<Promise<any> | null>(null);
  const lastTagTypeRef = useRef<TagType | null>(null);
  
  // Calculate stats whenever messages change
  useEffect(() => {
    if (messages.length > 0) {
      calculateResponseGap();
      calculateTagCounts();
    }
  }, [messages]);
  
  // Track if all engines are complete to prevent unnecessary analysis
  const [allEnginesComplete, setAllEnginesComplete] = useState(false);

  // Fetch vibe summary only on personaId change (initial load)
  useEffect(() => {
    if (personaId && !fetchVibeSummaryRef.current) {
      // Check analysis status first to see if engines are complete
      fetch(`/api/analyze/status?targetPersonaId=${personaId}`)
        .then(res => res.json())
        .then(status => {
          if (status.allEnginesComplete) {
            setAllEnginesComplete(true);
            setAnalysisStatus('complete');
          }
          // Only fetch vibe summary if engines aren't complete or if we need to check for updates
          fetchVibeSummary(false);
        })
        .catch(() => {
          // On error, still try to fetch vibe summary
          fetchVibeSummary(false);
        });
    }
  }, [personaId]);

  // Poll analysis status when analysis is in progress
  useEffect(() => {
    if (analysisStatus === 'analyzing' && personaId && !allEnginesComplete) {
      const interval = setInterval(async () => {
        try {
          const response = await fetch(`/api/analyze/status?targetPersonaId=${personaId}`);
          if (response.ok) {
            const status = await response.json();
            setAnalysisProgress({
              progress: status.progress,
              messagesAnalyzed: status.messagesAnalyzed,
              totalMessages: status.totalMessages,
              status: status.status,
            });
            
            // Update allEnginesComplete state
            if (status.allEnginesComplete) {
              setAllEnginesComplete(true);
            }
            
            // Update analysis status based on API response
            if (status.status === 'complete' || status.allEnginesComplete) {
              setAnalysisStatus('complete');
              setAllEnginesComplete(true);
              // Trigger data refresh when analysis completes to get latest results (but don't force re-analysis)
              fetchVibeSummary(false);
            } else if (status.status === 'in-progress' || status.status === 'partial') {
              setAnalysisStatus('analyzing');
            }
          }
        } catch (error) {
          console.error('Error fetching analysis status:', error);
        }
      }, 2000); // Poll every 2 seconds
      
      return () => clearInterval(interval);
    } else {
      // Clear progress when not analyzing
      setAnalysisProgress(null);
    }
  }, [analysisStatus, personaId]);

  const calculateTagCounts = () => {
    const counts = {
      redFlags: 0,
      greenFlags: 0,
      opportunities: 0,
      coachingNotes: 0,
    };

    messages.forEach((msg) => {
      // Check tagType field first
      if (msg.tagType === 'red-flag' || msg.signal === 'red-flag') counts.redFlags++;
      if (msg.tagType === 'green-flag') counts.greenFlags++;
      if (msg.tagType === 'opportunity' || msg.signal === 'missed-dive') counts.opportunities++;
      
      // Check for coaching-note in tagType
      if (msg.tagType === 'coaching-note') {
        counts.coachingNotes++;
      } else {
        // Also check metadata for coaching-note tagType (coaching notes are stored in metadata)
        // This is needed because coaching notes don't have a signal field
        try {
          // Note: messages might have metadata as a string or object
          // We need to check if the message has metadata that indicates it's a coaching note
          // This is handled in chat-view.tsx where metadata is parsed and tagType is set
          // But as a fallback, we can check if there's any indication of coaching note
        } catch (e) {
          // Ignore parse errors
        }
      }
    });

    setTagCounts(counts);
  };

  const handleTagClick = (tagType: TagType) => {
    const matchingMessages = messages.filter((msg) => {
      if (tagType === 'red-flag') return msg.tagType === 'red-flag' || msg.signal === 'red-flag';
      if (tagType === 'green-flag') return msg.tagType === 'green-flag';
      if (tagType === 'opportunity') return msg.tagType === 'opportunity' || msg.signal === 'missed-dive';
      if (tagType === 'coaching-note') return msg.tagType === 'coaching-note';
      return false;
    });

    if (matchingMessages.length === 0) return;

    // If tag type changed, reset to -1 so first click goes to index 0
    if (lastTagTypeRef.current !== tagType) {
      lastTagTypeRef.current = tagType;
      setCurrentTagIndices(new Map(currentTagIndices).set(tagType, -1));
    }

    const currentIndex = currentTagIndices.get(tagType) ?? -1;
    
    // Cycle to next message (wrap around: -1 -> 0 -> 1 -> ... -> length-1 -> 0)
    const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % matchingMessages.length;
    const targetMessage = matchingMessages[nextIndex];

    // Update the index for this tag type
    setCurrentTagIndices(new Map(currentTagIndices).set(tagType, nextIndex));

    if (targetMessage && onTagClick) {
      onTagClick(tagType, targetMessage.id);
    } else if (targetMessage) {
      // Use setTimeout to ensure DOM is ready
      setTimeout(() => {
        const messageElement = document.getElementById(`message-${targetMessage.id}`);
        if (messageElement) {
          messageElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
    }
  };

  const calculateResponseGap = () => {
    if (messages.length < 2) {
      setResponseGap(null);
      return;
    }

    const userResponseTimes: number[] = [];
    const partnerResponseTimes: number[] = [];

    for (let i = 1; i < messages.length; i++) {
      const prevMsg = messages[i - 1];
      const currentMsg = messages[i];
      
      // Use isFromUser flag if available, otherwise fallback to sender === 'user'
      const prevIsUser = prevMsg.isFromUser ?? (prevMsg.sender === 'user');
      const currentIsUser = currentMsg.isFromUser ?? (currentMsg.sender === 'user');
      
      // Only calculate gap if sender changed (alternating messages)
      if (prevIsUser !== currentIsUser) {
        const gap = currentMsg.createdAt.getTime() - prevMsg.createdAt.getTime();
        const gapHours = gap / (1000 * 60 * 60);

        if (currentIsUser) {
          userResponseTimes.push(gapHours);
        } else {
          partnerResponseTimes.push(gapHours);
        }
      }
    }

    const userAvg = userResponseTimes.length > 0
      ? userResponseTimes.reduce((a, b) => a + b, 0) / userResponseTimes.length
      : 0;
    const partnerAvg = partnerResponseTimes.length > 0
      ? partnerResponseTimes.reduce((a, b) => a + b, 0) / partnerResponseTimes.length
      : 0;

    // Only set responseGap if we have data from both sides
    if (userResponseTimes.length === 0 && partnerResponseTimes.length === 0) {
      setResponseGap(null);
      return;
    }

    let consistency = 'Steady';
    if (userResponseTimes.length > 0 && partnerResponseTimes.length > 0) {
      const diff = Math.abs(userAvg - partnerAvg);
      if (diff < 2) {
        consistency = 'In sync';
      } else if (diff < 6) {
        consistency = 'Steady';
      } else if (diff < 12) {
        consistency = 'Variable';
      } else {
        consistency = 'Unpredictable';
      }
    } else if (userResponseTimes.length > 0) {
      consistency = 'Waiting for partner responses';
    } else {
      consistency = 'Waiting for your responses';
    }

    setResponseGap({ userAvg, partnerAvg, consistency });
  };

  const fetchVibeSummary = async (forceRefresh: boolean = false) => {
    // #region agent log
    fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'vibe-dashboard.tsx:291',message:'fetchVibeSummary called',data:{forceRefresh,allEnginesComplete,analysisStatus},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
    // #endregion

    // If all engines are complete and not forcing refresh, skip analysis and just fetch cached data
    if (allEnginesComplete && !forceRefresh) {
      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'vibe-dashboard.tsx:296',message:'Skipping analysis - engines complete',data:{allEnginesComplete,forceRefresh},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
      // #endregion
      setAnalysisStatus('complete');
      // Still fetch data but with forceRefresh: false to get cached results
    }

    if (fetchVibeSummaryRef.current && !forceRefresh) {
      try {
        await fetchVibeSummaryRef.current;
        return;
      } catch (e) {
        // Continue with new request if previous one failed
      }
    }
    
    // Deduplicate: if there's already a request in progress, wait for it
    if (analysisRequestRef.current && !forceRefresh) {
      try {
        await analysisRequestRef.current;
        return; // Use the result from the existing request
      } catch (e) {
        // Continue with new request if previous one failed
      }
    }
    
    setIsLoading(true);
    // Only set to analyzing if engines aren't complete
    if (!allEnginesComplete) {
      setAnalysisStatus('analyzing');
    }
    
    // Create the fetch promise
    // If all engines are complete, always use forceRefresh: false to prevent re-analysis
    const effectiveForceRefresh = allEnginesComplete ? false : forceRefresh;
    
    // #region agent log
    fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'vibe-dashboard.tsx:320',message:'Calling analyze API',data:{forceRefresh,effectiveForceRefresh,allEnginesComplete},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
    // #endregion

    const analysisFetchPromise = fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        targetPersonaId: personaId,
        forceRefresh: effectiveForceRefresh,
      }),
    });
    
    // Store promise for deduplication (wrapped to return data)
    let responseData: any = null;
    analysisRequestRef.current = analysisFetchPromise.then(async (response) => {
      if (response.ok) {
        responseData = await response.json();
        return responseData;
      }
      throw new Error('Analysis request failed');
    });
    
    const requestPromise = (async () => {
      try {
        // Wait for the promise to resolve (which reads the body)
        const data = await analysisRequestRef.current;
        
        if (data) {
          
          setVibeSummary(data.recentSignal || 'Building connection...');
          setEnergyLevel(data.energyLevel || 50);
          setWarmthLevel(data.warmthLevel || 50);
          
          // Update nextLikelyMove - prefer engine data, fallback to enrichedAnalysis
          // Try multiple sources: nextLikelyMove, nextMoveDetails.recommendedAction, tacticalMove
          const nextMoveText = data.nextLikelyMove 
            || (data.nextMoveDetails?.recommendedAction) 
            || (data.actionPlan?.tacticalMove)
            || (data.tacticalMove)
            || 'They will likely respond positively';
          setNextLikelyMove(nextMoveText);
          
          // Update actionPlan - merge with engine data fields
          const mergedActionPlan = {
            ...(data.actionPlan || {}),
            // Include engine data fields if available
            ...(data.tacticalMove ? { tacticalMove: data.tacticalMove } : {}),
            ...(data.goalProgress ? { goalProgress: data.goalProgress } : {}),
            ...(data.nextSteps ? { nextSteps: data.nextSteps } : {}),
            ...(data.obstacles ? { obstacles: data.obstacles } : {}),
            ...(data.nextMoveDetails ? { nextMoveDetails: data.nextMoveDetails } : {}),
            ...(data.strategicOptions ? { strategicOptions: data.strategicOptions } : {}),
            ...(data.riskAssessment ? { riskAssessment: data.riskAssessment } : {}),
            // Ensure we have at least one of the core fields
            ...(data.nextMoveDetails?.recommendedAction ? { tacticalMove: data.nextMoveDetails.recommendedAction } : {}),
          };
          
          // Only set actionPlan if we have at least one meaningful field
          const hasActionPlanData = mergedActionPlan.tacticalMove 
            || mergedActionPlan.energyAdjustment 
            || mergedActionPlan.goalProgress
            || mergedActionPlan.nextSteps?.length > 0
            || mergedActionPlan.nextMoveDetails;
          setActionPlan(hasActionPlanData ? mergedActionPlan : null);
          
          setSuccessRate(data.successRate);
          setGrowthRate(data.growthRate);
          
          // Extract goal progress - try multiple sources
          let progressValue = data.rapportScore || 0;
          // First try engine data goalProgress
          if (data.goalProgress) {
            const progressMatch = String(data.goalProgress).match(/(\d+)%/);
            if (progressMatch) {
              progressValue = parseInt(progressMatch[1], 10);
            }
          }
          // Fallback to actionPlan.goalProgress
          else if (data.actionPlan?.goalProgress) {
            const progressMatch = String(data.actionPlan.goalProgress).match(/(\d+)%/);
            if (progressMatch) {
              progressValue = parseInt(progressMatch[1], 10);
            } else {
              progressValue = data.rapportScore || 0;
            }
          }
          setGoalProgress(progressValue);
          
          // Extract personality snapshot - merge with engine data
          if (data.personalitySnapshot) {
            const mergedSnapshot = {
              ...data.personalitySnapshot,
              // Include engine data fields
              ...(data.keyLearnings ? { keyLearnings: data.keyLearnings } : {}),
              ...(data.communicationPreferences ? { communicationPreferences: data.communicationPreferences } : {}),
              ...(data.emotionalProfile ? { emotionalProfile: data.emotionalProfile } : {}),
              ...(data.timeInsights ? { timeInsights: data.timeInsights } : {}),
              ...(data.vibe ? { vibe: data.vibe } : {}),
              ...(data.vibeTrend ? { vibeTrend: data.vibeTrend } : {}),
              ...(data.vibeInsights ? { vibeInsights: data.vibeInsights } : {}),
              ...(data.vibeRecommendation ? { vibeRecommendation: data.vibeRecommendation } : {}),
            };
            setPersonalitySnapshot(mergedSnapshot);
          } else if (data.keyLearnings || data.timeInsights || data.vibe) {
            // If no personalitySnapshot but we have engine data, create one
            setPersonalitySnapshot({
              ...(data.keyLearnings ? { keyLearnings: data.keyLearnings } : {}),
              ...(data.communicationPreferences ? { communicationPreferences: data.communicationPreferences } : {}),
              ...(data.emotionalProfile ? { emotionalProfile: data.emotionalProfile } : {}),
              ...(data.timeInsights ? { timeInsights: data.timeInsights } : {}),
              ...(data.vibe ? { vibe: data.vibe } : {}),
              ...(data.vibeTrend ? { vibeTrend: data.vibeTrend } : {}),
              ...(data.vibeInsights ? { vibeInsights: data.vibeInsights } : {}),
              ...(data.vibeRecommendation ? { vibeRecommendation: data.vibeRecommendation } : {}),
            });
          }
          
          // Update allEnginesComplete state if returned from API
          if (data.allEnginesComplete !== undefined) {
            setAllEnginesComplete(data.allEnginesComplete);
          }

          // Check if comprehensive audio is available
          if (data.dailyBriefingUrl) {
            setDailyBriefingUrl(data.dailyBriefingUrl);
            setAnalysisStatus('complete');
          } else if (allEnginesComplete || data.allEnginesComplete) {
            // If engines are complete but audio isn't ready, still mark as complete
            setAnalysisStatus('complete');
          } else {
            // Audio is being generated in background
            setAnalysisStatus('generating-audio');
            // Poll for audio URL (check every 3 seconds, max 45 seconds)
            // Use longer interval to reduce API calls and prevent unnecessary refreshes
            let attempts = 0;
            const maxAttempts = 15;
            const checkAudioInterval = setInterval(async () => {
              attempts++;
              try {
                // Only check for audio URL, don't trigger any refreshes
                // Use deduplication to avoid duplicate requests
                let checkData: any;
                if (analysisRequestRef.current) {
                  try {
                    checkData = await analysisRequestRef.current;
                  } catch (e) {
                    // If existing request failed, make a new one
                    const checkResponse = await fetch('/api/analyze', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ 
                        targetPersonaId: personaId,
                        forceRefresh: false, // Never force refresh during polling
                      }),
                    });
                    if (checkResponse.ok) {
                      checkData = await checkResponse.json();
                    }
                  }
                } else {
                  const checkResponse = await fetch('/api/analyze', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                      targetPersonaId: personaId,
                      forceRefresh: false, // Never force refresh during polling
                    }),
                  });
                  if (checkResponse.ok) {
                    checkData = await checkResponse.json();
                  }
                }
                
                if (checkData?.dailyBriefingUrl) {
                  setDailyBriefingUrl(checkData.dailyBriefingUrl);
                  setAnalysisStatus('complete');
                  clearInterval(checkAudioInterval);
                  // Don't call onAnalysisRefresh here - polling is just checking status
                }
              } catch (e) {
                // Ignore errors during polling
              }
              if (attempts >= maxAttempts) {
                setAnalysisStatus('complete'); // Give up and show as complete
                clearInterval(checkAudioInterval);
              }
            }, 3000); // Increased from 2000 to 3000 to reduce API calls
          }
          
          // Only call onAnalysisRefresh if this was a manual refresh (forceRefresh = true)
          // Never call it during polling or automatic checks
          if (onAnalysisRefresh && forceRefresh) {
            onAnalysisRefresh();
          }
        }
      } catch (error) {
        console.error('Error fetching vibe summary:', error);
        setAnalysisStatus('complete'); // Set to complete even on error
        throw error;
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
        fetchVibeSummaryRef.current = null;
        analysisRequestRef.current = null; // Clear analysis ref when done
      }
    })();
    
    fetchVibeSummaryRef.current = requestPromise;
    await requestPromise;
  };

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await fetchVibeSummary(true);
    if (onAnalysisRefresh) {
      setTimeout(() => {
        onAnalysisRefresh();
      }, 500);
    }
  };

  const handleGenerateShare = async () => {
    setIsGeneratingShare(true);
    try {
      const response = await fetch('/api/shares/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personaId }),
      });

      if (response.ok) {
        const data = await response.json();
        const url = `${window.location.origin}/share/${data.shareToken}`;
        setShareUrl(url);
      }
    } catch (error) {
      console.error('Error generating share:', error);
    } finally {
      setIsGeneratingShare(false);
    }
  };

  const handleCopyShare = async () => {
    if (shareUrl) {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };



  return (
    <motion.div
      initial={{ x: 300, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      className="hidden md:flex flex-1 flex-col border-l border-[#3C2A21] bg-[#1A120B] overflow-y-auto overflow-x-hidden"
    >
      <div className="p-6 space-y-6">
        {/* Top Section: Audio Play Button (Most Important) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold uppercase tracking-wide" style={{ color: '#E7DEC8' }}>
              Intelligence
            </h3>
            <div className="flex items-center gap-2">
              {/* Buttons removed for now */}
            </div>
          </div>

          {/* Comprehensive Audio Player - Top Priority */}
          <div className="space-y-2">
            {/* Analysis Status - Only show if analyzing, hide when complete */}
            {analysisStatus === 'analyzing' && !allEnginesComplete && analysisProgress && (
              <div className="space-y-2 p-3 rounded-lg" style={{ backgroundColor: '#26201D', border: '1px solid #3C2A21' }}>
                <div className="text-xs text-[#ADA29D] flex items-center gap-2">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>AI is analyzing your conversation...</span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span style={{ color: '#ADA29D' }}>
                      {analysisProgress.messagesAnalyzed} / {analysisProgress.totalMessages} messages
                    </span>
                    <span style={{ color: '#14B8A6' }}>
                      {analysisProgress.progress}%
                    </span>
                  </div>
                  <div
                    className="w-full h-1.5 rounded-full overflow-hidden"
                    style={{ backgroundColor: '#3C2A21' }}
                  >
                    <motion.div
                      className="h-full"
                      style={{ backgroundColor: '#14B8A6' }}
                      initial={{ width: 0 }}
                      animate={{ width: `${analysisProgress.progress}%` }}
                      transition={{ duration: 0.3, ease: 'easeOut' }}
                    />
                  </div>
                </div>
              </div>
            )}
            
            {/* Audio Player Component */}
            <div className="p-4 rounded-lg" style={{ backgroundColor: '#26201D', border: '1px solid #3C2A21' }}>
              <AudioPlayer
                audioUrl={dailyBriefingUrl}
                title="Comprehensive Analysis"
              />
            </div>
          </div>
        </div>

        {/* Intelligence Legend - Icon Grid */}
        <IntelligenceLegend counts={tagCounts} onTagClick={handleTagClick} />

        {/* Icon-Based Stats Grid */}
        <div className="grid grid-cols-4 gap-3">
          {/* Vibe Summary */}
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowVibePopup(true)}
            className="flex flex-col items-center gap-2 p-3 rounded-lg transition-all"
            style={{ backgroundColor: '#3C2A21' }}
          >
            <Info className="h-5 w-5" style={{ color: '#14B8A6' }} />
            <span className="text-xs" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>Vibe</span>
          </motion.button>

          {/* Energy Level */}
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowEnergyPopup(true)}
            className="flex flex-col items-center gap-2 p-3 rounded-lg relative overflow-hidden transition-all"
            style={{ backgroundColor: '#3C2A21' }}
          >
            <Zap className="h-5 w-5 relative z-10" style={{ color: '#14B8A6' }} />
            <div
              className="absolute bottom-0 left-0 right-0 transition-all duration-500"
              style={{
                height: `${energyLevel}%`,
                backgroundColor: 'rgba(20, 184, 166, 0.3)',
              }}
            />
            <span className="text-xs relative z-10" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>Energy</span>
          </motion.button>

          {/* Warmth Level */}
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowWarmthPopup(true)}
            className="flex flex-col items-center gap-2 p-3 rounded-lg relative overflow-hidden transition-all"
            style={{ backgroundColor: '#3C2A21' }}
          >
            <Heart className="h-5 w-5 relative z-10" style={{ color: '#14B8A6' }} />
            <div
              className="absolute bottom-0 left-0 right-0 transition-all duration-500"
              style={{
                height: `${warmthLevel}%`,
                backgroundColor: 'rgba(20, 184, 166, 0.3)',
              }}
            />
            <span className="text-xs relative z-10" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>Warmth</span>
          </motion.button>

          {/* Timing/Consistency */}
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowTimingPopup(true)}
            className="flex flex-col items-center gap-2 p-3 rounded-lg transition-all"
            style={{ backgroundColor: '#3C2A21' }}
          >
            <Clock className="h-5 w-5" style={{ color: '#14B8A6' }} />
            <span className="text-xs" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>Timing</span>
          </motion.button>
        </div>

        {/* Goal Progress Icon */}
        {goal && (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowGoalPopup(true)}
            className="w-full flex items-center gap-3 p-3 rounded-lg transition-all"
            style={{ backgroundColor: '#3C2A21' }}
          >
            <Target className="h-5 w-5" style={{ color: '#14B8A6' }} />
            <div className="flex-1">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium" style={{ color: '#E7DEC8' }}>Goal Progress</span>
                <span className="text-xs" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>{goalProgress}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: '#1A120B' }}>
                <motion.div
                  className="h-full"
                  style={{ backgroundColor: '#14B8A6' }}
                  initial={{ width: 0 }}
                  animate={{ width: `${goalProgress}%` }}
                  transition={{ duration: 0.5 }}
                />
              </div>
            </div>
          </motion.button>
        )}

        {/* Next Move Icon */}
        {(nextLikelyMove && nextLikelyMove.trim() !== '' && nextLikelyMove !== 'They will likely respond positively') && (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowNextMovePopup(true)}
            className="w-full flex items-center gap-3 p-3 rounded-lg transition-all"
            style={{ backgroundColor: '#3C2A21' }}
          >
            <TrendingUp className="h-5 w-5" style={{ color: '#14B8A6' }} />
            <span className="text-xs flex-1 text-left" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
              Next Move
            </span>
          </motion.button>
        )}

        {/* Action Plan Icon */}
        {actionPlan && (actionPlan.tacticalMove || actionPlan.nextMoveDetails || (actionPlan.nextSteps && actionPlan.nextSteps.length > 0) || actionPlan.goalProgress) && (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowActionPlanPopup(true)}
            className="w-full flex items-center gap-3 p-3 rounded-lg transition-all"
            style={{ backgroundColor: '#3C2A21' }}
          >
            <MessageSquare className="h-5 w-5" style={{ color: '#14B8A6' }} />
            <span className="text-xs flex-1 text-left" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
              Action Plan
            </span>
          </motion.button>
        )}

        {/* What We've Learned Icon */}
        {personalitySnapshot && (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowPersonalityPopup(true)}
            className="w-full flex items-center gap-3 p-3 rounded-lg transition-all"
            style={{ backgroundColor: '#3C2A21' }}
          >
            <Brain className="h-5 w-5" style={{ color: '#14B8A6' }} />
            <span className="text-xs flex-1 text-left" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
              What We've Learned
            </span>
          </motion.button>
        )}
      </div>

      {/* Popups */}
      {showVibePopup && (
        <InsightPopup
          key="vibe-popup"
          type="coaching-note"
          insight={vibeSummary || 'Building connection...'}
          messageId="vibe-summary"
          onClose={() => setShowVibePopup(false)}
        />
      )}

      {showEnergyPopup && (
        <InsightPopup
          key="energy-popup"
          type="coaching-note"
          insight={`Energy: ${energyLevel}/100. ${energyLevel < 40 ? 'Consider increasing engagement.' : energyLevel > 80 ? 'You\'re very engaged! Match their energy.' : 'Energy level is well-balanced.'}`}
          messageId="energy-level"
          onClose={() => setShowEnergyPopup(false)}
        />
      )}

      {showWarmthPopup && (
        <InsightPopup
          key="warmth-popup"
          type="coaching-note"
          insight={`Warmth: ${warmthLevel}/100. ${warmthLevel < 40 ? 'Try showing more emotional connection.' : warmthLevel > 80 ? 'Great warmth! Keep it authentic.' : 'Warmth level is appropriate.'}`}
          messageId="warmth-level"
          onClose={() => setShowWarmthPopup(false)}
        />
      )}

      {showTimingPopup && (
        <InsightPopup
          key="timing-popup"
          type="coaching-note"
          insight={(() => {
            // First try to use timeInsights from engine data
            if (personalitySnapshot?.timeInsights) {
              const timeInsights = personalitySnapshot.timeInsights;
              const insights: string[] = [];
              
              if (timeInsights.responseTimePattern) {
                insights.push(`Response Time: ${timeInsights.responseTimePattern.averageResponseTime || 'N/A'}, Trend: ${timeInsights.responseTimePattern.responseTimeTrend || 'stable'}`);
              }
              if (timeInsights.conversationTiming) {
                insights.push(`Best Time: ${timeInsights.conversationTiming.bestTimeToEngage || 'N/A'}, Frequency: ${timeInsights.conversationTiming.conversationFrequency || 'moderate'}`);
              }
              if (timeInsights.timingInsights && Array.isArray(timeInsights.timingInsights) && timeInsights.timingInsights.length > 0) {
                insights.push(...timeInsights.timingInsights);
              }
              
              if (insights.length > 0) {
                return insights.join('. ');
              }
            }
            
            // Fallback to calculated responseGap
            if (responseGap) {
              return `${personaName}: ${responseGap.partnerAvg > 0 ? responseGap.partnerAvg.toFixed(1) + 'h' : 'N/A'} avg. You: ${responseGap.userAvg > 0 ? responseGap.userAvg.toFixed(1) + 'h' : 'N/A'} avg. Status: ${responseGap.consistency}.`;
            }
            
            return 'Not enough message data to calculate response timing. Need at least 2 alternating messages between you and the other person.';
          })()}
          messageId="timing"
          onClose={() => setShowTimingPopup(false)}
        />
      )}

      {showGoalPopup && goal && (
        <InsightPopup
          key="goal-popup"
          type="coaching-note"
          insight={`Progress toward "${goal}": ${goalProgress}%. ${goalProgress < 30 ? 'Focus on building initial rapport.' : goalProgress < 70 ? 'Good progress. Look for opportunities to deepen connection.' : 'Excellent progress! Maintain momentum.'}`}
          messageId="goal-progress"
          onClose={() => setShowGoalPopup(false)}
        />
      )}

      {showNextMovePopup && nextLikelyMove && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(26, 18, 11, 0.8)' }}
          onClick={() => setShowNextMovePopup(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full p-6 rounded-lg space-y-4"
            style={{ backgroundColor: '#26201D', border: '1px solid #14B8A6' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold flex items-center gap-2" style={{ color: '#E7DEC8' }}>
                <TrendingUp className="h-5 w-5" style={{ color: '#14B8A6' }} />
                Next Move
              </h3>
              <button
                onClick={() => setShowNextMovePopup(false)}
                className="text-sm"
                style={{ color: '#ADA29D' }}
              >
                Close
              </button>
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'rgba(231, 222, 200, 0.87)' }}>
              {nextLikelyMove}
            </p>
            {actionPlan?.nextMoveDetails && (
              <div className="mt-4 pt-4 border-t" style={{ borderColor: '#3C2A21' }}>
                <h4 className="text-sm font-medium mb-2" style={{ color: '#E7DEC8' }}>Recommended Action</h4>
                <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.87)' }}>
                  {actionPlan.nextMoveDetails.recommendedAction || actionPlan.tacticalMove}
                </p>
                {actionPlan.nextMoveDetails.rationale && (
                  <p className="text-xs mt-2" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                    {actionPlan.nextMoveDetails.rationale}
                  </p>
                )}
              </div>
            )}
          </motion.div>
        </div>
      )}

      {showActionPlanPopup && actionPlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(26, 18, 11, 0.8)' }}
          onClick={() => setShowActionPlanPopup(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full p-6 rounded-lg space-y-4 max-h-[80vh] overflow-y-auto"
            style={{ backgroundColor: '#26201D', border: '1px solid #14B8A6' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold flex items-center gap-2" style={{ color: '#E7DEC8' }}>
                <MessageSquare className="h-5 w-5" style={{ color: '#14B8A6' }} />
                Action Plan
              </h3>
              <button
                onClick={() => setShowActionPlanPopup(false)}
                className="text-sm"
                style={{ color: '#ADA29D' }}
              >
                Close
              </button>
            </div>
            
            <div className="space-y-4">
              {actionPlan.tacticalMove && (
                <div>
                  <h4 className="text-sm font-medium mb-1" style={{ color: '#E7DEC8' }}>Tactical Move</h4>
                  <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.87)' }}>
                    {actionPlan.tacticalMove}
                  </p>
                </div>
              )}
              
              {actionPlan.energyAdjustment && (
                <div>
                  <h4 className="text-sm font-medium mb-1" style={{ color: '#E7DEC8' }}>Energy Adjustment</h4>
                  <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.87)' }}>
                    {actionPlan.energyAdjustment}
                  </p>
                </div>
              )}
              
              {actionPlan.goalProgress && (
                <div>
                  <h4 className="text-sm font-medium mb-1" style={{ color: '#E7DEC8' }}>Goal Progress</h4>
                  <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.87)' }}>
                    {actionPlan.goalProgress}
                  </p>
                </div>
              )}
              
              {actionPlan.nextSteps && Array.isArray(actionPlan.nextSteps) && actionPlan.nextSteps.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium mb-1" style={{ color: '#E7DEC8' }}>Next Steps</h4>
                  <ul className="list-disc list-inside space-y-1">
                    {actionPlan.nextSteps.slice(0, 5).map((step: any, idx: number) => (
                      <li key={idx} className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.87)' }}>
                        {typeof step === 'string' ? step : step.step || step}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              
              {actionPlan.obstacles && Array.isArray(actionPlan.obstacles) && actionPlan.obstacles.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium mb-1" style={{ color: '#E7DEC8' }}>Watch Out For</h4>
                  <ul className="list-disc list-inside space-y-1">
                    {actionPlan.obstacles.slice(0, 3).map((obstacle: any, idx: number) => (
                      <li key={idx} className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.87)' }}>
                        {typeof obstacle === 'string' ? obstacle : obstacle.obstacle || obstacle}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}

      {showPersonalityPopup && personalitySnapshot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(26, 18, 11, 0.8)' }}
          onClick={() => setShowPersonalityPopup(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            className="max-w-2xl w-full p-6 rounded-lg space-y-4 max-h-[80vh] overflow-y-auto"
            style={{ backgroundColor: '#26201D', border: '1px solid #3C2A21' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold flex items-center gap-2" style={{ color: '#E7DEC8' }}>
                <Brain className="h-5 w-5" style={{ color: '#14B8A6' }} />
                What We've Learned About {personaName}
              </h3>
              <button
                onClick={() => setShowPersonalityPopup(false)}
                className="text-sm"
                style={{ color: '#ADA29D' }}
              >
                Close
              </button>
            </div>

            <div className="space-y-4">
              {personalitySnapshot.communicationStyle && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <MessageSquare className="h-4 w-4" style={{ color: '#14B8A6' }} />
                    <h4 className="text-sm font-semibold uppercase tracking-wide" style={{ color: '#E7DEC8' }}>
                      Communication Style
                    </h4>
                  </div>
                  <p className="text-sm pl-6" style={{ color: '#ADA29D' }}>
                    {personalitySnapshot.communicationStyle}
                  </p>
                </div>
              )}

              {personalitySnapshot.emotionalPatterns && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Heart className="h-4 w-4" style={{ color: '#14B8A6' }} />
                    <h4 className="text-sm font-semibold uppercase tracking-wide" style={{ color: '#E7DEC8' }}>
                      Emotional Patterns
                    </h4>
                  </div>
                  <p className="text-sm pl-6" style={{ color: '#ADA29D' }}>
                    {personalitySnapshot.emotionalPatterns}
                  </p>
                </div>
              )}

              {personalitySnapshot.interests && personalitySnapshot.interests.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Sparkles className="h-4 w-4" style={{ color: '#14B8A6' }} />
                    <h4 className="text-sm font-semibold uppercase tracking-wide" style={{ color: '#E7DEC8' }}>
                      Interests
                    </h4>
                  </div>
                  <div className="flex flex-wrap gap-2 pl-6">
                    {personalitySnapshot.interests.map((interest, index) => (
                      <span
                        key={`interest-${String(interest)}-${index}`}
                        className="px-3 py-1 rounded-full text-xs"
                        style={{ backgroundColor: '#3C2A21', color: '#E7DEC8' }}
                      >
                        {interest}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {personalitySnapshot.responsePatterns && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <MessageSquare className="h-4 w-4" style={{ color: '#14B8A6' }} />
                    <h4 className="text-sm font-semibold uppercase tracking-wide" style={{ color: '#E7DEC8' }}>
                      Response Patterns
                    </h4>
                  </div>
                  <p className="text-sm pl-6" style={{ color: '#ADA29D' }}>
                    {personalitySnapshot.responsePatterns}
                  </p>
                </div>
              )}

              {(!personalitySnapshot.communicationStyle && !personalitySnapshot.emotionalPatterns && 
                (!personalitySnapshot.interests || personalitySnapshot.interests.length === 0) && 
                !personalitySnapshot.responsePatterns) && (
                <p className="text-sm text-center py-4" style={{ color: '#ADA29D' }}>
                  {allEnginesComplete || analysisStatus === 'complete' 
                    ? `Analysis complete, but we need more conversation data to learn about ${personaName}.`
                    : `Still learning about ${personaName}... Keep the conversation going!`}
                </p>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}
