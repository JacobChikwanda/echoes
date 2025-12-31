import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (!user || authError) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const { id: personaId } = await params;

    // Verify persona belongs to user
    const persona = await prisma.targetPersona.findFirst({
      where: {
        id: personaId,
        userId: user.id,
      },
    });

    if (!persona) {
      return NextResponse.json({ error: 'Persona not found' }, { status: 404 });
    }

    // Get latest analysis
    const latestAnalysis = await prisma.analysisHistory.findFirst({
      where: {
        targetPersonaId: personaId,
      },
      orderBy: {
        timestamp: 'desc',
      },
      select: {
        audioUrl: true,
        analysisTextHash: true,
        actionPlan: true,
        currentVibe: true,
        timestamp: true,
      },
    });

    return NextResponse.json(latestAnalysis || {});
  } catch (error: any) {
    console.error('Error fetching latest analysis:', error);
    return NextResponse.json(
      { error: 'Failed to fetch latest analysis' },
      { status: 500 }
    );
  }
}

