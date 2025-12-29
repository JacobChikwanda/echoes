import { ReactNode } from 'react';
import { Header } from '@/components/header';

export default function RegisterLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="h-screen w-screen overflow-hidden bg-background">
      <Header />
      <main className="h-full pt-16">{children}</main>
    </div>
  );
}

