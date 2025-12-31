import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (!user || authError) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const targetPersonaId = searchParams.get('targetPersonaId');

    if (!targetPersonaId) {
      return NextResponse.json(
        { error: 'targetPersonaId is required' },
        { status: 400 }
      );
    }

    // Verify persona belongs to user
    const persona = await prisma.targetPersona.findFirst({
      where: {
        id: targetPersonaId,
        userId: user.id,
      },
    });

    if (!persona) {
      return NextResponse.json({ error: 'Persona not found' }, { status: 404 });
    }

    const messages = await prisma.message.findMany({
      where: { targetPersonaId },
      orderBy: { createdAt: 'asc' }, // Order by parsed timestamp ascending
      select: {
        id: true,
        text: true,
        sender: true,
        isFromUser: true, // Include isFromUser flag
        signal: true,
        metadata: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ messages });
  } catch (error: any) {
    console.error('Error fetching messages:', error);
    return NextResponse.json(
      { error: 'Failed to fetch messages' },
      { status: 500 }
    );
  }
}

