'use client';

import { Skeleton } from '@/components/ui/skeleton';

export function ChatSkeleton() {
  return (
    <div className="h-screen w-screen flex bg-[#1A120B] overflow-hidden">
      {/* Left Side - Chat */}
      <div className="flex-1 flex flex-col p-4 space-y-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className={`flex ${i % 2 === 0 ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`flex flex-col max-w-[70%] ${i % 2 === 0 ? 'bg-[#14B8A6]' : 'bg-[#3C2A21]'} rounded-lg`}
              style={{ padding: '8px 12px' }}
            >
              {/* Top Layer: Name + Icon */}
              <div className="flex items-center justify-between gap-2 mb-1">
                <Skeleton
                  className="h-3 w-12"
                  style={{ backgroundColor: i % 2 === 0 ? 'rgba(26, 18, 11, 0.3)' : 'rgba(231, 222, 200, 0.3)' }}
                />
                {i % 3 === 0 && (
                  <Skeleton
                    className="h-4 w-4 rounded-full"
                    style={{ backgroundColor: i % 2 === 0 ? 'rgba(26, 18, 11, 0.3)' : 'rgba(231, 222, 200, 0.3)' }}
                  />
                )}
              </div>
              
              {/* Mid Layer: Content */}
              <div className="mb-1">
                <Skeleton
                  className={`h-4 ${i % 2 === 0 ? 'w-40' : 'w-48'} mb-1`}
                  style={{ backgroundColor: i % 2 === 0 ? 'rgba(26, 18, 11, 0.3)' : 'rgba(231, 222, 200, 0.3)' }}
                />
                {i % 2 === 1 && (
                  <Skeleton
                    className="h-4 w-32"
                    style={{ backgroundColor: 'rgba(231, 222, 200, 0.3)' }}
                  />
                )}
              </div>
              
              {/* Bottom Layer: Timestamp */}
              <div className="flex items-center justify-end gap-1">
                <Skeleton
                  className="h-2.5 w-12"
                  style={{ backgroundColor: i % 2 === 0 ? 'rgba(26, 18, 11, 0.3)' : 'rgba(231, 222, 200, 0.3)' }}
                />
                {i % 2 === 0 && (
                  <Skeleton
                    className="h-3 w-3 rounded"
                    style={{ backgroundColor: 'rgba(26, 18, 11, 0.3)' }}
                  />
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Right Side - Vibe Dashboard */}
      <div className="hidden md:flex flex-1 border-l border-[#3C2A21] p-6 space-y-4">
        <div className="space-y-3 w-full">
          <Skeleton className="h-6 w-24" style={{ backgroundColor: '#3C2A21' }} />
          <Skeleton className="h-12 w-full rounded-lg" style={{ backgroundColor: '#3C2A21' }} />
        </div>
        <div className="grid grid-cols-4 gap-3">
          <Skeleton className="h-16 w-full rounded-lg" style={{ backgroundColor: '#3C2A21' }} />
          <Skeleton className="h-16 w-full rounded-lg" style={{ backgroundColor: '#3C2A21' }} />
          <Skeleton className="h-16 w-full rounded-lg" style={{ backgroundColor: '#3C2A21' }} />
          <Skeleton className="h-16 w-full rounded-lg" style={{ backgroundColor: '#3C2A21' }} />
        </div>
        <Skeleton className="h-12 w-full rounded-lg" style={{ backgroundColor: '#3C2A21' }} />
        <Skeleton className="h-12 w-full rounded-lg" style={{ backgroundColor: '#3C2A21' }} />
      </div>
    </div>
  );
}

