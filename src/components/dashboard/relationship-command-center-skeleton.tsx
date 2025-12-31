'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { motion } from 'framer-motion';

export function RelationshipCommandCenterSkeleton() {
  return (
    <div className="flex flex-col h-full w-full bg-[#1A120B] overflow-hidden">
      {/* Header Skeleton */}
      <div className="flex-shrink-0 p-6 border-b border-[#3C2A21]">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-8 w-64" style={{ backgroundColor: '#3C2A21' }} />
            <Skeleton className="h-4 w-48" style={{ backgroundColor: '#3C2A21' }} />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-10 w-40 rounded-lg" style={{ backgroundColor: '#3C2A21' }} />
            <Skeleton className="h-10 w-40 rounded-lg" style={{ backgroundColor: '#3C2A21' }} />
          </div>
        </div>
      </div>

      {/* Main Content Area Skeleton */}
      <div className="flex-1 flex overflow-hidden">
        {/* Connection Galaxy Area Skeleton */}
        <div className="flex-1 relative flex items-center justify-center">
          <div className="relative w-full h-full flex items-center justify-center">
            {/* Central node */}
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3 }}
              className="absolute"
            >
              <Skeleton className="h-16 w-16 rounded-full" style={{ backgroundColor: '#3C2A21' }} />
            </motion.div>
            
            {/* Orbiting nodes */}
            {[0, 1, 2, 3].map((i) => {
              const angle = (i * Math.PI * 2) / 4;
              const radius = 120;
              const x = Math.cos(angle) * radius;
              const y = Math.sin(angle) * radius;
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.3, delay: i * 0.1 }}
                  className="absolute"
                  style={{
                    transform: `translate(${x}px, ${y}px)`,
                  }}
                >
                  <Skeleton className="h-12 w-12 rounded-full" style={{ backgroundColor: '#3C2A21' }} />
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Right Sidebar Skeleton */}
        <div className="w-[350px] border-l border-[#3C2A21] overflow-y-auto p-6 space-y-6">
          {/* Daily Vibe Check Skeleton */}
          <div className="p-6 rounded-lg space-y-4" style={{ backgroundColor: '#3C2A21', border: '1px solid #3D2A1F' }}>
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-5 rounded" style={{ backgroundColor: '#26201D' }} />
              <Skeleton className="h-6 w-32" style={{ backgroundColor: '#26201D' }} />
            </div>
            <Skeleton className="h-4 w-full" style={{ backgroundColor: '#26201D' }} />
            <Skeleton className="h-4 w-3/4" style={{ backgroundColor: '#26201D' }} />
            <div className="space-y-2 pt-2">
              <Skeleton className="h-10 w-full rounded-lg" style={{ backgroundColor: '#26201D' }} />
              <Skeleton className="h-10 w-full rounded-lg" style={{ backgroundColor: '#26201D' }} />
              <Skeleton className="h-10 w-full rounded-lg" style={{ backgroundColor: '#26201D' }} />
            </div>
          </div>

          {/* Global Summary Skeleton */}
          <div className="p-4 rounded-lg space-y-2" style={{ backgroundColor: '#3C2A21', border: '1px solid #3D2A1F' }}>
            <Skeleton className="h-4 w-24" style={{ backgroundColor: '#26201D' }} />
            <Skeleton className="h-3 w-full" style={{ backgroundColor: '#26201D' }} />
            <Skeleton className="h-3 w-full" style={{ backgroundColor: '#26201D' }} />
            <Skeleton className="h-3 w-2/3" style={{ backgroundColor: '#26201D' }} />
          </div>
        </div>
      </div>
    </div>
  );
}

