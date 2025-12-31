import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import { ChatView } from '@/components/chat/chat-view';

export default async function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/');
  }

  // Fetch persona and verify ownership
  const persona = await prisma.targetPersona.findFirst({
    where: {
      id,
      userId: user.id,
    },
    select: {
      id: true,
      name: true,
      gender: true,
      goal: true,
      relationshipType: true,
      context: true,
    },
  });

  if (!persona) {
    // Invalid ID - will show error state in component
    return <ChatView personaId={id} persona={null} />;
  }

  return <ChatView personaId={id} persona={persona} />;
}

