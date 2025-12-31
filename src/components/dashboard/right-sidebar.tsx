'use client';

import { useState, useEffect, useRef } from 'react';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { TrendingUp, Share2, Copy, Check, Play, Loader2, Info, Flag, CheckCircle, Lightbulb } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AnalysisSkeleton } from './analysis-skeleton';
import { InsightPopup } from '@/components/chat/insight-popup';
import { motion } from 'framer-motion';

interface RightSidebarProps {
  rapportScore?: number;
  selectedMessageId?: string;
  insights?: string;
  targetPersonaId?: string;
}

export function RightSidebar({
  rapportScore = 0,
  selectedMessageId,
  insights = 'Building strong rapport through active listening',
  targetPersonaId,
}: RightSidebarProps) {
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [analysis, setAnalysis] = useState<any>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  
  // Request deduplication ref
  const analysisRequestRef = useRef<Promise<any> | null>(null);
  
  // Popup states
  const [showRapportPopup, setShowRapportPopup] = useState(false);
  const [showSignalPopup, setShowSignalPopup] = useState(false);
  const [showRedFlagsPopup, setShowRedFlagsPopup] = useState(false);
  const [showGreenFlagsPopup, setShowGreenFlagsPopup] = useState(false);
  const [showOpportunitiesPopup, setShowOpportunitiesPopup] = useState(false);

  useEffect(() => {
    if (targetPersonaId) {
      fetchAnalysis();
    } else {
      setAnalysis(null);
      setIsThinking(false);
    }
  }, [targetPersonaId]);

  useEffect(() => {
    if (targetPersonaId && !analysis) {
      setIsThinking(true);
    } else {
      setIsThinking(false);
    }
  }, [targetPersonaId, analysis]);

  const fetchAnalysis = async () => {
    if (!targetPersonaId) return;
    
    // Deduplicate: if there's already a request in progress, wait for it
    if (analysisRequestRef.current) {
      try {
        await analysisRequestRef.current;
        return; // Use the result from the existing request
      } catch (e) {
        // Continue with new request if previous one failed
      }
    }
    
    setIsAnalyzing(true);
    try {
      // Create new request
      const analysisPromise = fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetPersonaId }),
      }).then(async (response) => {
        if (response.ok) {
          const data = await response.json();
          setAnalysis(data);
          return data;
        }
        throw new Error('Analysis request failed');
      });
      
      analysisRequestRef.current = analysisPromise;
      await analysisPromise;
      analysisRequestRef.current = null;
    } catch (error) {
      console.error('Error fetching analysis:', error);
      analysisRequestRef.current = null;
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGenerateShare = async () => {
    setIsGenerating(true);
    try {
      const response = await fetch('/api/shares/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (response.ok) {
        const data = await response.json();
        const url = `${window.location.origin}/share/${data.shareToken}`;
        setShareUrl(url);
      }
    } catch (error) {
      console.error('Error generating share:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async () => {
    if (shareUrl) {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handlePlayAudio = async () => {
    if (!targetPersonaId) return;
    setIsPlayingAudio(true);
    try {
      const response = await fetch(`/api/audio/get-analysis?personaId=${targetPersonaId}`);
      if (response.ok) {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        await audio.play();
        audio.onended = () => {
          URL.revokeObjectURL(url);
          setIsPlayingAudio(false);
        };
      } else {
        setIsPlayingAudio(false);
      }
    } catch (error) {
      console.error('Error playing audio:', error);
      setIsPlayingAudio(false);
    }
  };

  const getPopupPosition = () => {
    if (typeof window === 'undefined') return { x: 0, y: 0 };
    return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  };

  const currentRapportScore = analysis?.rapportScore ?? rapportScore;
  const recentSignal = analysis?.recentSignal || insights;

  return (
    <>
      {/* Desktop Sidebar - Full Width Panel */}
      {targetPersonaId && (
        <aside className="hidden md:flex flex-1 flex-col h-full bg-[#1A120B] border-l border-[#3C2A21] overflow-hidden">
          <div className="p-6 space-y-6 overflow-y-auto">
            {/* Top Section: Audio Play Button (Most Important) */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold uppercase tracking-wide" style={{ color: '#E7DEC8' }}>
                Intelligence
              </h3>
              <button
                onClick={handlePlayAudio}
                disabled={isPlayingAudio || isAnalyzing}
                className="w-full py-3 px-4 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                style={{
                  backgroundColor: isPlayingAudio ? '#3C2A21' : '#14B8A6',
                  color: isPlayingAudio ? '#E7DEC8' : '#1A120B',
                  border: isPlayingAudio ? '1px solid #14B8A6' : 'none',
                }}
              >
                {isPlayingAudio ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Playing...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    <span>Play Audio Insights</span>
                  </>
                )}
              </button>
            </div>

            {/* Icon-Based Stats Grid */}
            <div className="grid grid-cols-3 gap-3">
              {/* Rapport Score */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowRapportPopup(true)}
                className="flex flex-col items-center gap-2 p-3 rounded-lg transition-all relative overflow-hidden"
                style={{ backgroundColor: '#3C2A21' }}
              >
                <TrendingUp className="h-5 w-5 relative z-10" style={{ color: '#14B8A6' }} />
                <div
                  className="absolute bottom-0 left-0 right-0 transition-all duration-500"
                  style={{
                    height: `${currentRapportScore}%`,
                    backgroundColor: 'rgba(20, 184, 166, 0.3)',
                  }}
                />
                <span className="text-xs relative z-10 font-medium" style={{ color: '#E7DEC8' }}>
                  {currentRapportScore}%
                </span>
                <span className="text-[10px] relative z-10" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                  Rapport
                </span>
              </motion.button>

              {/* Recent Signal */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowSignalPopup(true)}
                className="flex flex-col items-center gap-2 p-3 rounded-lg transition-all"
                style={{ backgroundColor: '#3C2A21' }}
              >
                <Info className="h-5 w-5" style={{ color: '#14B8A6' }} />
                <span className="text-[10px]" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                  Signal
                </span>
              </motion.button>

              {/* Red Flags Count */}
              {analysis?.redFlags?.length > 0 && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setShowRedFlagsPopup(true)}
                  className="flex flex-col items-center gap-2 p-3 rounded-lg transition-all"
                  style={{ backgroundColor: '#3C2A21' }}
                >
                  <Flag className="h-5 w-5" style={{ color: '#A0522D' }} />
                  <span className="text-xs font-medium" style={{ color: '#E7DEC8' }}>
                    {analysis.redFlags.length}
                  </span>
                  <span className="text-[10px]" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                    Red Flags
                  </span>
                </motion.button>
              )}

              {/* Green Flags Count */}
              {analysis?.greenFlags?.length > 0 && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setShowGreenFlagsPopup(true)}
                  className="flex flex-col items-center gap-2 p-3 rounded-lg transition-all"
                  style={{ backgroundColor: '#3C2A21' }}
                >
                  <CheckCircle className="h-5 w-5" style={{ color: '#20B2AA' }} />
                  <span className="text-xs font-medium" style={{ color: '#E7DEC8' }}>
                    {analysis.greenFlags.length}
                  </span>
                  <span className="text-[10px]" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                    Green Flags
                  </span>
                </motion.button>
              )}

              {/* Opportunities Count */}
              {analysis?.missedOpportunities?.length > 0 && (
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setShowOpportunitiesPopup(true)}
                  className="flex flex-col items-center gap-2 p-3 rounded-lg transition-all"
                  style={{ backgroundColor: '#3C2A21' }}
                >
                  <Lightbulb className="h-5 w-5" style={{ color: '#14B8A6' }} />
                  <span className="text-xs font-medium" style={{ color: '#E7DEC8' }}>
                    {analysis.missedOpportunities.length}
                  </span>
                  <span className="text-[10px]" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                    Opportunities
                  </span>
                </motion.button>
              )}
            </div>

            {/* Loading State */}
            {isThinking && !analysis && (
              <div className="p-3 bg-[#3C2A21] border border-[#3D2A1F] rounded-lg">
                <p className="text-xs flex items-center gap-2" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                  <span className="h-2 w-2 bg-[#14B8A6] rounded-full animate-pulse" />
                  Thinking...
                </p>
              </div>
            )}

            {isAnalyzing && (
              <AnalysisSkeleton />
            )}

            {/* Sharing Section */}
            <div className="space-y-3 pt-4 border-t border-[#3C2A21]">
              <Button
                onClick={handleGenerateShare}
                disabled={isGenerating}
                className="w-full"
                variant="outline"
                style={{
                  borderColor: '#3C2A21',
                  color: '#E7DEC8',
                }}
              >
                <Share2 className="h-4 w-4 mr-2" />
                {isGenerating ? 'Generating...' : 'Generate Shared View'}
              </Button>
              {shareUrl && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 p-2 bg-[#3C2A21] rounded-lg">
                    <input
                      type="text"
                      value={shareUrl}
                      readOnly
                      className="flex-1 text-xs bg-transparent border-none outline-none"
                      style={{ color: '#E7DEC8' }}
                    />
                    <button
                      onClick={handleCopy}
                      className="p-1.5 hover:bg-[#1A120B] rounded transition-colors"
                      aria-label="Copy link"
                    >
                      {copied ? (
                        <Check className="h-4 w-4" style={{ color: '#14B8A6' }} />
                      ) : (
                        <Copy className="h-4 w-4" style={{ color: 'rgba(231, 222, 200, 0.6)' }} />
                      )}
                    </button>
                  </div>
                  <p className="text-xs" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                    Share this link to let others view the analysis
                  </p>
                </div>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Mobile Drawer - Unchanged */}
      {targetPersonaId && (
        <div className="md:hidden fixed top-4 right-4 z-50">
          <Sheet>
            <SheetTrigger asChild>
              <button className="p-2 rounded-lg bg-card border border-border shadow-lg hover:bg-muted transition-colors">
                <TrendingUp className="h-5 w-5 text-primary" />
              </button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] p-0 bg-card">
              <div className="p-4 space-y-4 h-full overflow-y-auto">
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-primary" />
                    <h2 className="text-lg font-semibold text-card-foreground">Rapport Meter</h2>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Connection Depth</span>
                      <span className="font-medium text-card-foreground">
                        {currentRapportScore}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary transition-all duration-300"
                        style={{ width: `${currentRapportScore}%` }}
                      />
                    </div>
                  </div>
                </div>
                <div className="space-y-3 pt-4 border-t border-border">
                  <h3 className="text-sm font-semibold text-card-foreground uppercase tracking-wide">
                    Insights
                  </h3>
                  <div className="space-y-2">
                    <div className="p-3 bg-muted rounded-lg">
                      <p className="text-xs text-muted-foreground mb-1">Recent Signal</p>
                      <p className="text-sm text-card-foreground">{recentSignal}</p>
                    </div>
                  </div>
                </div>
                <div className="space-y-3 pt-4 border-t border-border">
                  <Button
                    onClick={handleGenerateShare}
                    disabled={isGenerating}
                    className="w-full"
                    variant="outline"
                  >
                    <Share2 className="h-4 w-4 mr-2" />
                    {isGenerating ? 'Generating...' : 'Generate Shared View'}
                  </Button>
                  {shareUrl && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 p-2 bg-muted rounded-lg">
                        <input
                          type="text"
                          value={shareUrl}
                          readOnly
                          className="flex-1 text-xs bg-transparent border-none outline-none text-card-foreground"
                        />
                        <button
                          onClick={handleCopy}
                          className="p-1.5 hover:bg-background rounded transition-colors"
                          aria-label="Copy link"
                        >
                          {copied ? (
                            <Check className="h-4 w-4 text-primary" />
                          ) : (
                            <Copy className="h-4 w-4 text-muted-foreground" />
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Share this link to let others view the analysis
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      )}

      {/* Popups */}
      {showRapportPopup && (
        <InsightPopup
          type="coaching-note"
          insight={`Connection depth: ${currentRapportScore}%. ${currentRapportScore < 30 ? 'Focus on building initial rapport.' : currentRapportScore < 70 ? 'Good progress. Look for opportunities to deepen connection.' : 'Excellent rapport! Maintain momentum.'}`}
          messageId="rapport-score"
          onClose={() => setShowRapportPopup(false)}
          position={getPopupPosition()}
        />
      )}

      {showSignalPopup && (
        <InsightPopup
          type="coaching-note"
          insight={recentSignal}
          messageId="recent-signal"
          onClose={() => setShowSignalPopup(false)}
          position={getPopupPosition()}
        />
      )}

      {showRedFlagsPopup && analysis?.redFlags?.length > 0 && (
        <InsightPopup
          type="red-flag"
          insight={analysis.redFlags.map((flag: any) => flag.reason || flag.insight).join('. ')}
          messageId="red-flags"
          onClose={() => setShowRedFlagsPopup(false)}
          position={getPopupPosition()}
        />
      )}

      {showGreenFlagsPopup && analysis?.greenFlags?.length > 0 && (
        <InsightPopup
          type="green-flag"
          insight={analysis.greenFlags.map((flag: any) => flag.reason || flag.insight).join('. ')}
          messageId="green-flags"
          onClose={() => setShowGreenFlagsPopup(false)}
          position={getPopupPosition()}
        />
      )}

      {showOpportunitiesPopup && analysis?.missedOpportunities?.length > 0 && (
        <InsightPopup
          type="opportunity"
          insight={analysis.missedOpportunities.map((opp: any) => opp.suggestion || opp.insight).join('. ')}
          messageId="opportunities"
          onClose={() => setShowOpportunitiesPopup(false)}
          position={getPopupPosition()}
        />
      )}
    </>
  );
}
