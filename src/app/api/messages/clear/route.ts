import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (!user || authError) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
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
      return NextResponse.json(
        { error: 'Persona not found' },
        { status: 404 }
      );
    }

    // Delete all messages for this persona
    const deletedMessages = await prisma.message.deleteMany({
      where: { targetPersonaId },
    });

    // Delete all analysis history for this persona
    const deletedAnalysis = await prisma.analysisHistory.deleteMany({
      where: { targetPersonaId },
    });

    return NextResponse.json({ 
      success: true, 
      deletedMessages: deletedMessages.count,
      deletedAnalysis: deletedAnalysis.count,
    });
  } catch (error: any) {
    console.error('Error clearing messages:', error);
    return NextResponse.json(
      { error: 'Failed to clear messages' },
      { status: 500 }
    );
  }
}

