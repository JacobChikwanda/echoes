import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (!user || authError) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const body = await request.json();
    const { scenarioId, question, selectedOption, optionValue, audioUrl } = body as {
      scenarioId: string;
      question: string;
      selectedOption: string;
      optionValue: string;
      audioUrl?: string;
    };

    // Upsert response (update if already answered)
    const response = await prisma.vibeCheckResponse.upsert({
      where: {
        userId_scenarioId: {
          userId: user.id,
          scenarioId,
        },
      },
      update: {
        question,
        selectedOption,
        optionValue,
        audioUrl: audioUrl || undefined,
        answeredAt: new Date(),
      },
      create: {
        userId: user.id,
        scenarioId,
        question,
        selectedOption,
        optionValue,
        audioUrl: audioUrl || undefined,
      },
    });

    // Update lastVibeCheckDate in profile to today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    await prisma.profile.update({
      where: { id: user.id },
      data: { lastVibeCheckDate: today },
    });

    return NextResponse.json({ success: true, response });
  } catch (error: any) {
    console.error('Error saving vibe check response:', error);
    return NextResponse.json(
      { error: 'Failed to save response' },
      { status: 500 }
    );
  }
}

