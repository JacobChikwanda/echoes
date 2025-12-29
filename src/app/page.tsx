import { Header } from '@/components/header';
import { LandingView } from '@/components/views/landing-view';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // If user is logged in, redirect to appropriate page
  if (user) {
    const profile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { emailConfirmed: true, onboarded: true },
    });

    if (!profile?.emailConfirmed) {
      redirect('/login?confirm=required');
    }

    if (!profile?.onboarded) {
      redirect('/onboarding');
    }

    redirect('/dashboard');
  }

  return (
    <div className="h-screen w-screen overflow-hidden bg-background">
      <Header />
      <main className="h-full pt-16">
        <LandingView />
      </main>
    </div>
  );
}
