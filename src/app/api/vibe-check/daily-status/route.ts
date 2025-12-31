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

    // Get user profile to check last vibe check date
    const profile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { lastVibeCheckDate: true },
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const lastVibeCheckDate = profile?.lastVibeCheckDate 
      ? new Date(profile.lastVibeCheckDate)
      : null;
    
    if (lastVibeCheckDate) {
      lastVibeCheckDate.setHours(0, 0, 0, 0);
    }

    const hasAnsweredToday = lastVibeCheckDate && lastVibeCheckDate.getTime() === today.getTime();

    // Get today's response if exists
    const todayResponse = hasAnsweredToday
      ? await prisma.vibeCheckResponse.findFirst({
          where: {
            userId: user.id,
            answeredAt: {
              gte: today,
            },
          },
          orderBy: { answeredAt: 'desc' },
        })
      : null;

    return NextResponse.json({
      hasAnsweredToday,
      lastVibeCheckDate: profile?.lastVibeCheckDate || null,
      todayResponse: todayResponse ? {
        scenarioId: todayResponse.scenarioId,
        question: todayResponse.question,
        selectedOption: todayResponse.selectedOption,
        optionValue: todayResponse.optionValue,
        audioUrl: todayResponse.audioUrl,
        answeredAt: todayResponse.answeredAt,
      } : null,
    });
  } catch (error: any) {
    console.error('Error checking daily vibe check status:', error);
    return NextResponse.json(
      { error: 'Failed to check daily status' },
      { status: 500 }
    );
  }
}

