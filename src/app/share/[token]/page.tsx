import { prisma } from '@/lib/prisma';
import { notFound } from 'next/navigation';
import { ShareView } from '@/components/dashboard/share-view';

export default async function SharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const share = await prisma.share.findUnique({
    where: { shareToken: token },
    include: {
      user: {
        select: {
          name: true,
        },
      },
    },
  });

  if (!share) {
    notFound();
  }

  // Check if share has expired
  if (share.expiresAt && share.expiresAt < new Date()) {
    notFound();
  }

  return <ShareView shareToken={token} />;
}

