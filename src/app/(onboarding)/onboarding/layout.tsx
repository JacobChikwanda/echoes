import { ReactNode } from 'react';

export default function OnboardingLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="h-screen w-screen bg-background overflow-hidden">
      {children}
    </div>
  );
}

