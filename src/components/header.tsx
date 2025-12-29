'use client';

import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';
import { useViewStore } from '@/store/view-store';
import { useEffect, useState } from 'react';
import { HowItWorksOverlay } from '@/components/how-it-works-overlay';

export function Header() {
  const { theme, setTheme } = useTheme();
  const { currentView, setView } = useViewStore();
  const [mounted, setMounted] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleGetStarted = () => {
    if (currentView === 'landing') {
      setView('auth');
    } else {
      setView('landing');
    }
  };

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-40 flex items-center justify-between px-3 sm:px-6 py-3 sm:py-4 bg-background/80 backdrop-blur-sm border-b border-border">
        <a
          href="/"
          className="text-lg sm:text-xl font-bold text-foreground hover:text-[#38BDF8] transition-colors cursor-pointer"
        >
          Echoes
        </a>
        <button
          onClick={() => setShowHowItWorks(true)}
          className="absolute left-1/2 -translate-x-1/2 text-xs sm:text-sm font-medium text-foreground hover:text-[#38BDF8] transition-colors cursor-pointer"
        >
          How it Works
        </button>
        <div className="flex items-center gap-2 sm:gap-3">
          {currentView === 'landing' && (
            <>
              <a
                href="/login"
                className="text-xs sm:text-sm font-medium text-foreground hover:text-[#38BDF8] transition-colors px-2 sm:px-3 py-1.5 rounded-lg hover:bg-muted"
              >
                Log In
              </a>
              <a
                href="/register"
                className="text-xs sm:text-sm font-semibold text-white bg-[#38BDF8] hover:bg-[#0EA5E9] transition-colors px-3 sm:px-4 py-1.5 rounded-lg"
              >
                Get Started
              </a>
            </>
          )}
          {mounted && (
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="p-1.5 sm:p-2 rounded-lg hover:bg-muted transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 sm:h-5 sm:w-5 text-foreground" />
              ) : (
                <Moon className="h-4 w-4 sm:h-5 sm:w-5 text-foreground" />
              )}
            </button>
          )}
        </div>
      </header>
      <HowItWorksOverlay
        isOpen={showHowItWorks}
        onClose={() => setShowHowItWorks(false)}
      />
    </>
  );
}

