'use client';

import { motion } from 'framer-motion';
import { Sparkles, Loader2 } from 'lucide-react';
import { useState } from 'react';

interface EchoesInsightCardProps {
  name: string;
  vibe?: string;
  insight?: string;
  isProcessing: boolean;
  onStartEchoing: (name: string, gender: 'Male' | 'Female') => void;
}

export function EchoesInsightCard({
  name: initialName,
  vibe,
  insight,
  isProcessing,
  onStartEchoing,
}: EchoesInsightCardProps) {
  const [name, setName] = useState(initialName);
  const [gender, setGender] = useState<'Male' | 'Female'>('Male');
  if (isProcessing) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="space-y-6"
      >
        <div className="text-center space-y-4">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
            className="mx-auto w-16 h-16 rounded-full flex items-center justify-center"
            style={{ backgroundColor: '#3C2A21' }}
          >
            <Loader2 className="h-8 w-8" style={{ color: '#E7DEC8' }} />
          </motion.div>
          <div>
            <h3 className="text-lg font-semibold mb-2" style={{ color: '#E7DEC8' }}>
              Processing...
            </h3>
            <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
              Analyzing conversation dynamics
            </p>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="text-center space-y-2">
        <Sparkles className="h-8 w-8 mx-auto" style={{ color: '#E7DEC8' }} />
        <h3 className="text-lg font-semibold" style={{ color: '#E7DEC8' }}>
          Profile Preview
        </h3>
      </div>

      <div
        className="p-6 rounded-lg space-y-4"
        style={{ backgroundColor: '#3C2A21' }}
      >
        <div>
          <label className="text-xs font-medium mb-1 block" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
            Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border"
            style={{
              backgroundColor: '#1A120B',
              borderColor: '#3C2A21',
              color: '#E7DEC8',
            }}
            placeholder="Enter name"
          />
        </div>

        <div>
          <label className="text-xs font-medium mb-1 block" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
            Gender
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => setGender('Male')}
              className={`flex-1 py-2 px-4 rounded-lg border transition-colors ${
                gender === 'Male' ? 'font-medium' : ''
              }`}
              style={{
                backgroundColor: gender === 'Male' ? '#14B8A6' : '#1A120B',
                borderColor: gender === 'Male' ? '#14B8A6' : '#3C2A21',
                color: gender === 'Male' ? '#1A120B' : '#E7DEC8',
              }}
            >
              Male
            </button>
            <button
              onClick={() => setGender('Female')}
              className={`flex-1 py-2 px-4 rounded-lg border transition-colors ${
                gender === 'Female' ? 'font-medium' : ''
              }`}
              style={{
                backgroundColor: gender === 'Female' ? '#14B8A6' : '#1A120B',
                borderColor: gender === 'Female' ? '#14B8A6' : '#3C2A21',
                color: gender === 'Female' ? '#1A120B' : '#E7DEC8',
              }}
            >
              Female
            </button>
          </div>
        </div>

        {vibe && (
          <div>
            <p className="text-xs font-medium mb-1" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
              Vibe
            </p>
            <p className="text-base" style={{ color: '#E7DEC8' }}>
              {vibe}
            </p>
          </div>
        )}

        {insight && (
          <div>
            <p className="text-xs font-medium mb-1" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
              AI Insight
            </p>
            <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.8)' }}>
              {insight}
            </p>
          </div>
        )}
      </div>

      <button
        onClick={() => onStartEchoing(name, gender)}
        disabled={!name.trim()}
        className="w-full py-3 px-6 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        style={{
          backgroundColor: '#14B8A6',
          color: '#1A120B',
        }}
      >
        Start Echoing
      </button>
    </motion.div>
  );
}

