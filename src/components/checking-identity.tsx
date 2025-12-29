'use client';

import { Skeleton } from '@/components/ui/skeleton';

export function CheckingIdentity() {
  return (
    <div className="flex flex-col items-center justify-center h-full space-y-4 px-4">
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-4 w-48" />
      <div className="space-y-2 mt-4">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-3 w-40" />
      </div>
    </div>
  );
}

