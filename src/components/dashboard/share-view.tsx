'use client';

import { useEffect, useState } from 'react';
import { TrendingUp, Brain, Heart, MessageSquare, Sparkles } from 'lucide-react';
import { AudioPlayer } from '@/components/ui/audio-player';

interface ShareViewProps {
  shareToken: string;
}

export function ShareView({ shareToken }: ShareViewProps) {
  const [data, setData] = useState<{
    personaName?: string;
    rapportScore: number;
    insights: string[];
    personalitySnapshot?: {
      communicationStyle: string;
      emotionalPatterns: string;
      interests: string[];
      responsePatterns: string;
    };
    dailyBriefingUrl?: string;
    audioUrl?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchShareData = async () => {
      try {
        const response = await fetch(`/api/shares/${shareToken}`);
        if (response.ok) {
          const shareData = await response.json();
          setData(shareData);
        }
      } catch (error) {
        console.error('Error fetching share data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchShareData();
  }, [shareToken]);


  if (loading) {
    return (
      <div className="min-h-screen bg-[#1A120B] flex items-center justify-center">
        <div className="flex items-center gap-2" style={{ color: '#E7DEC8' }}>
          <Loader2 className="h-5 w-5 animate-spin" />
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#1A120B] flex items-center justify-center">
        <p style={{ color: '#ADA29D' }}>Share not found or expired</p>
      </div>
    );
  }

  const audioUrl = data.dailyBriefingUrl || data.audioUrl;
  const personality = data.personalitySnapshot;

  return (
    <div className="min-h-screen bg-[#1A120B] p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="p-6 rounded-lg" style={{ backgroundColor: '#26201D', border: '1px solid #3C2A21' }}>
          <h1 className="text-2xl font-bold mb-1" style={{ color: '#E7DEC8' }}>
            Echoes Analysis
            {data.personaName && <span className="text-[#14B8A6]"> - {data.personaName}</span>}
          </h1>
          <p className="text-sm" style={{ color: '#ADA29D' }}>Shared view - Read only</p>
        </div>

        {/* Audio Player */}
        {audioUrl && (
          <div className="p-6 rounded-lg" style={{ backgroundColor: '#26201D', border: '1px solid #3C2A21' }}>
            <AudioPlayer
              audioUrl={audioUrl}
              title="Comprehensive Analysis Audio"
            />
          </div>
        )}

        {/* Rapport Meter */}
        <div className="p-6 rounded-lg" style={{ backgroundColor: '#26201D', border: '1px solid #3C2A21' }}>
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="h-5 w-5" style={{ color: '#14B8A6' }} />
            <h2 className="text-lg font-semibold" style={{ color: '#E7DEC8' }}>Rapport Meter</h2>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span style={{ color: '#ADA29D' }}>Connection Depth</span>
              <span className="font-medium" style={{ color: '#E7DEC8' }}>{data.rapportScore}%</span>
            </div>
            <div className="w-full h-3 rounded-full overflow-hidden" style={{ backgroundColor: '#3C2A21' }}>
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${data.rapportScore}%` }}
                transition={{ duration: 1, ease: 'easeOut' }}
                className="h-full"
                style={{ backgroundColor: '#14B8A6' }}
              />
            </div>
          </div>
        </div>

        {/* What We've Learned Section */}
        {personality && (
          <div className="p-6 rounded-lg" style={{ backgroundColor: '#26201D', border: '1px solid #3C2A21' }}>
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2" style={{ color: '#E7DEC8' }}>
              <Brain className="h-5 w-5" style={{ color: '#14B8A6' }} />
              What We've Learned About {data.personaName || 'This Person'}
            </h2>
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <MessageSquare className="h-4 w-4" style={{ color: '#14B8A6' }} />
                  <h3 className="text-sm font-semibold uppercase tracking-wide" style={{ color: '#E7DEC8' }}>
                    Communication Style
                  </h3>
                </div>
                <p className="text-sm" style={{ color: '#ADA29D' }}>
                  {personality.communicationStyle}
                </p>
              </div>
              
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Heart className="h-4 w-4" style={{ color: '#14B8A6' }} />
                  <h3 className="text-sm font-semibold uppercase tracking-wide" style={{ color: '#E7DEC8' }}>
                    Emotional Patterns
                  </h3>
                </div>
                <p className="text-sm" style={{ color: '#ADA29D' }}>
                  {personality.emotionalPatterns}
                </p>
              </div>
              
              {personality.interests && personality.interests.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Sparkles className="h-4 w-4" style={{ color: '#14B8A6' }} />
                    <h3 className="text-sm font-semibold uppercase tracking-wide" style={{ color: '#E7DEC8' }}>
                      Interests
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {personality.interests.map((interest, index) => (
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
              
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <MessageSquare className="h-4 w-4" style={{ color: '#14B8A6' }} />
                  <h3 className="text-sm font-semibold uppercase tracking-wide" style={{ color: '#E7DEC8' }}>
                    Response Patterns
                  </h3>
                </div>
                <p className="text-sm" style={{ color: '#ADA29D' }}>
                  {personality.responsePatterns}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Insights */}
        <div className="p-6 rounded-lg" style={{ backgroundColor: '#26201D', border: '1px solid #3C2A21' }}>
          <h3 className="text-sm font-semibold uppercase tracking-wide mb-4" style={{ color: '#E7DEC8' }}>
            Insights
          </h3>
          <div className="space-y-3">
            {data.insights.map((insight, index) => (
              <div key={`insight-${insight.substring(0, 30).replace(/\s/g, '-')}-${index}`} className="p-3 rounded-lg" style={{ backgroundColor: '#3C2A21' }}>
                <p className="text-sm" style={{ color: '#E7DEC8' }}>{insight}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

