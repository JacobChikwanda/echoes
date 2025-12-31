'use client';

import { useState } from 'react';
import { Volume2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface VoiceInsightProps {
  insightText: string;
}

export function VoiceInsight({ insightText }: VoiceInsightProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useState<HTMLAudioElement | null>(null)[0];

  const handleListen = async () => {
    if (audioUrl) {
      // Replay existing audio
      const audio = new Audio(audioUrl);
      audio.play();
      setIsPlaying(true);
      audio.onended = () => setIsPlaying(false);
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch('/api/voice-insight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: insightText }),
      });

      if (response.ok) {
        const data = await response.json();
        setAudioUrl(data.audioUrl);
        
        const audio = new Audio(data.audioUrl);
        audio.play();
        setIsPlaying(true);
        audio.onended = () => setIsPlaying(false);
      }
    } catch (error) {
      console.error('Error generating voice insight:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      <Button
        onClick={handleListen}
        disabled={isLoading || !insightText}
        variant="outline"
        className="w-full"
        size="sm"
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Generating...
          </>
        ) : (
          <>
            <Volume2 className="h-4 w-4 mr-2" />
            Listen to Vibe
          </>
        )}
      </Button>
      {isPlaying && (
        <p className="text-xs text-muted-foreground text-center">Playing...</p>
      )}
    </div>
  );
}

