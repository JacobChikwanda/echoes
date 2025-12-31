'use client';

import { motion } from 'framer-motion';
import { Target, Zap, Heart } from 'lucide-react';
import { useState } from 'react';
import { InsightPopup } from './insight-popup';

interface SmartStatsProps {
  goal?: string | null;
  goalProgress?: number;
  energyLevel: number;
  warmthLevel: number;
  vibeSnapshot: string;
  onGoalProgressClick?: () => void;
  onEnergyMeterClick?: () => void;
  onVibeSnapshotClick?: () => void;
}

export function SmartStats({
  goal,
  goalProgress = 0,
  energyLevel,
  warmthLevel,
  vibeSnapshot,
  onGoalProgressClick,
  onEnergyMeterClick,
  onVibeSnapshotClick,
}: SmartStatsProps) {
  const [showGoalPopup, setShowGoalPopup] = useState(false);
  const [showEnergyPopup, setShowEnergyPopup] = useState(false);
  const [showVibePopup, setShowVibePopup] = useState(false);

  const goalLabels: Record<string, string> = {
    'winning-them-over': 'Winning Them Over',
    'better-friend': 'Being a Better Friend',
    'fixing-misunderstanding': 'Fixing a Misunderstanding',
    'checking-vibes': 'Checking the Vibes',
    'professional': 'Professional/Formal',
  };

  const goalLabel = goal ? goalLabels[goal] || goal : 'No Goal Set';

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-wide" style={{ color: '#E7DEC8' }}>
        Smart Stats
      </h3>

      {/* Goal Progress Card */}
      <motion.button
        onClick={() => {
          setShowGoalPopup(true);
          onGoalProgressClick?.();
        }}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className="w-full p-4 rounded-lg border-2 text-left transition-all"
        style={{
          backgroundColor: '#3C2A21',
          borderColor: '#14B8A6',
        }}
      >
        <div className="flex items-center gap-2 mb-2">
          <Target className="h-4 w-4" style={{ color: '#14B8A6' }} />
          <span className="text-xs font-medium" style={{ color: '#E7DEC8' }}>
            Goal Progress
          </span>
        </div>
        <p className="text-xs mb-2" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
          {goalLabel}
        </p>
        <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: '#1A120B' }}>
          <motion.div
            className="h-full"
            style={{ backgroundColor: '#14B8A6' }}
            initial={{ width: 0 }}
            animate={{ width: `${goalProgress}%` }}
            transition={{ duration: 0.5 }}
          />
        </div>
        <p className="text-xs mt-2 text-right" style={{ color: '#14B8A6' }}>
          {goalProgress}%
        </p>
      </motion.button>

      {/* Energy Meter Card */}
      <motion.button
        onClick={() => {
          setShowEnergyPopup(true);
          onEnergyMeterClick?.();
        }}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className="w-full p-4 rounded-lg border-2 text-left transition-all"
        style={{
          backgroundColor: '#3C2A21',
          borderColor: '#14B8A6',
        }}
      >
        <div className="flex items-center gap-2 mb-2">
          <Zap className="h-4 w-4" style={{ color: '#14B8A6' }} />
          <span className="text-xs font-medium" style={{ color: '#E7DEC8' }}>
            Energy Meter
          </span>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
              Energy
            </span>
            <span className="text-xs font-medium" style={{ color: '#14B8A6' }}>
              {energyLevel}/100
            </span>
          </div>
          <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: '#1A120B' }}>
            <motion.div
              className="h-full"
              style={{ backgroundColor: '#14B8A6' }}
              initial={{ width: 0 }}
              animate={{ width: `${energyLevel}%` }}
              transition={{ duration: 0.5 }}
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
              Warmth
            </span>
            <span className="text-xs font-medium" style={{ color: '#14B8A6' }}>
              {warmthLevel}/100
            </span>
          </div>
          <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: '#1A120B' }}>
            <motion.div
              className="h-full"
              style={{ backgroundColor: '#20B2AA' }}
              initial={{ width: 0 }}
              animate={{ width: `${warmthLevel}%` }}
              transition={{ duration: 0.5 }}
            />
          </div>
        </div>
      </motion.button>

      {/* Vibe Snapshot Card */}
      <motion.button
        onClick={() => {
          setShowVibePopup(true);
          onVibeSnapshotClick?.();
        }}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className="w-full p-4 rounded-lg border-2 text-left transition-all"
        style={{
          backgroundColor: '#3C2A21',
          borderColor: '#14B8A6',
        }}
      >
        <div className="flex items-center gap-2 mb-2">
          <Heart className="h-4 w-4" style={{ color: '#14B8A6' }} />
          <span className="text-xs font-medium" style={{ color: '#E7DEC8' }}>
            Vibe Snapshot
          </span>
        </div>
        <p className="text-xs leading-relaxed" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
          {vibeSnapshot}
        </p>
      </motion.button>

      {/* Popups */}
      {showGoalPopup && (
        <InsightPopup
          key="goal-popup"
          type="coaching-note"
          insight={`Your progress toward "${goalLabel}" is at ${goalProgress}%. ${goalProgress < 30 ? 'Focus on building initial rapport and finding common ground.' : goalProgress < 70 ? 'You\'re making good progress. Look for opportunities to deepen the connection.' : 'Excellent progress! Maintain momentum and look for signs of mutual interest.'}`}
          messageId={`goal-progress-${goalProgress}-${goal || 'none'}`}
          onClose={() => setShowGoalPopup(false)}
          position={{ x: window.innerWidth / 2, y: window.innerHeight / 2 }}
        />
      )}

      {showEnergyPopup && (
        <InsightPopup
          key="energy-popup"
          type="coaching-note"
          insight={`Your energy level is ${energyLevel}/100 and warmth is ${warmthLevel}/100. ${energyLevel < 40 ? 'Consider increasing engagement and showing more enthusiasm.' : energyLevel > 80 ? 'You\'re very engaged! Make sure to match the other person\'s energy level.' : 'Your energy level is well-balanced.'} ${warmthLevel < 40 ? 'Try to show more warmth and emotional connection.' : warmthLevel > 80 ? 'You\'re showing great warmth! Keep it authentic.' : 'Your warmth level is appropriate for the relationship.'}`}
          messageId={`energy-meter-${energyLevel}-${warmthLevel}`}
          onClose={() => setShowEnergyPopup(false)}
          position={{ x: window.innerWidth / 2, y: window.innerHeight / 2 }}
        />
      )}

      {showVibePopup && (
        <InsightPopup
          key="vibe-popup"
          type="coaching-note"
          insight={vibeSnapshot}
          messageId={`vibe-snapshot-${vibeSnapshot.substring(0, 20).replace(/\s/g, '-')}`}
          onClose={() => setShowVibePopup(false)}
          position={{ x: window.innerWidth / 2, y: window.innerHeight / 2 }}
        />
      )}
    </div>
  );
}

