'use client';

import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Play, Pause } from 'lucide-react';
import { useViewStore } from '@/store/view-store';

export function VoiceIntro() {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const { currentView } = useViewStore();

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleEnded = () => setIsPlaying(false);
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);

    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);

    return () => {
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
    };
  }, []);

  useEffect(() => {
    if (currentView !== 'landing' && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlaying(false);
    }
  }, [currentView]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
    } else {
      audio.play().catch((error) => {
        console.error('Error playing audio:', error);
      });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      className="bg-card border border-border rounded-2xl p-3 sm:p-4 shadow-lg flex items-center gap-3 sm:gap-4 max-w-sm mx-auto w-full"
    >
      <audio ref={audioRef} src="/sounds/000_landing.mp3" preload="metadata" />
      <motion.button
        onClick={togglePlay}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className="flex-shrink-0 w-14 h-14 sm:w-12 sm:h-12 rounded-full bg-[#38BDF8] text-white flex items-center justify-center shadow-sm hover:bg-[#0EA5E9] transition-colors touch-manipulation"
        aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
      >
        <motion.div
          animate={isPlaying ? {} : { scale: [1, 1.08, 1] }}
          transition={{
            duration: 2.5,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          {isPlaying ? (
            <Pause className="h-5 w-5 sm:h-5 sm:w-5" fill="currentColor" />
          ) : (
            <Play className="h-5 w-5 sm:h-5 sm:w-5 ml-0.5" fill="currentColor" />
          )}
        </motion.div>
      </motion.button>
      <div className="flex-1 min-w-0">
        <h3 className="text-sm font-semibold text-foreground">Hear the Vibes</h3>
        <p className="text-xs text-muted-foreground">22-second intro</p>
      </div>
    </motion.div>
  );
}

