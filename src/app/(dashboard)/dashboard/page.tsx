import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import { DashboardView } from '@/components/dashboard/dashboard-view';

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/');
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: {
      attachment: true,
      commStyle: true,
      name: true,
      gender: true,
      email: true,
    },
  });

  if (!profile) {
    redirect('/');
  }

  return <DashboardView profile={profile} />;
}
