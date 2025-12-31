'use client';

import { motion } from 'framer-motion';
import { Flag, CheckCircle, Lightbulb, MessageSquare } from 'lucide-react';

export type TagType = 'red-flag' | 'green-flag' | 'opportunity' | 'coaching-note';

interface IntelligenceLegendProps {
  counts: {
    redFlags: number;
    greenFlags: number;
    opportunities: number;
    coachingNotes: number;
  };
  onTagClick: (tagType: TagType) => void;
}

export function IntelligenceLegend({ counts, onTagClick }: IntelligenceLegendProps) {
  const legendItems = [
    {
      type: 'red-flag' as TagType,
      icon: Flag,
      label: 'Red Flags',
      count: counts.redFlags,
      color: '#A0522D', // Muted Red (Coffee theme)
      bgColor: 'rgba(160, 82, 45, 0.1)',
    },
    {
      type: 'green-flag' as TagType,
      icon: CheckCircle,
      label: 'Green Flags',
      count: counts.greenFlags,
      color: '#20B2AA', // Vibrant Teal
      bgColor: 'rgba(32, 178, 170, 0.1)',
    },
    {
      type: 'opportunity' as TagType,
      icon: Lightbulb,
      label: 'Opportunities',
      count: counts.opportunities,
      color: '#14B8A6', // Teal accent
      bgColor: 'rgba(20, 184, 166, 0.1)',
    },
    {
      type: 'coaching-note' as TagType,
      icon: MessageSquare,
      label: "Coach's Notes",
      count: counts.coachingNotes,
      color: '#E7DEC8', // Cream
      bgColor: 'rgba(231, 222, 200, 0.1)',
    },
  ];

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-wide" style={{ color: '#E7DEC8' }}>
        Intelligence Legend
      </h3>
      <div className="grid grid-cols-2 gap-2">
        {legendItems.map((item) => {
          const Icon = item.icon;
          const hasItems = item.count > 0;
          
          return (
            <motion.button
              key={item.type}
              onClick={() => hasItems && onTagClick(item.type)}
              disabled={!hasItems}
              whileHover={hasItems ? { scale: 1.05 } : {}}
              whileTap={hasItems ? { scale: 0.95 } : {}}
              className={`p-3 rounded-lg border-2 transition-all text-left ${
                hasItems
                  ? 'cursor-pointer hover:border-opacity-60'
                  : 'cursor-not-allowed opacity-40'
              }`}
              style={{
                backgroundColor: item.bgColor,
                borderColor: hasItems ? item.color : '#3C2A21',
              }}
            >
              <div className="flex items-center gap-2 mb-1">
                <Icon className="h-4 w-4" style={{ color: item.color }} />
                <span className="text-xs font-medium" style={{ color: '#E7DEC8' }}>
                  {item.label}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span
                  className="text-lg font-bold"
                  style={{ color: hasItems ? item.color : 'rgba(231, 222, 200, 0.4)' }}
                >
                  {item.count}
                </span>
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

