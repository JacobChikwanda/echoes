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

    // Get user profile to check if onboarding is complete
    const profile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { onboarded: true },
    });

    // Check if user has answered today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const lastVibeCheckDate = profile?.lastVibeCheckDate 
      ? new Date(profile.lastVibeCheckDate)
      : null;
    
    if (lastVibeCheckDate) {
      lastVibeCheckDate.setHours(0, 0, 0, 0);
    }

    const hasAnsweredToday = lastVibeCheckDate && lastVibeCheckDate.getTime() === today.getTime();

    // Get saved vibe check responses
    const responses = await prisma.vibeCheckResponse.findMany({
      where: { userId: user.id },
      orderBy: { answeredAt: 'desc' },
    });

    // If user completed onboarding, mark onboarding scenarios as answered
    // (They were answered during onboarding but not saved to VibeCheckResponse)
    const onboardingScenarioIds = ['pressure-test', 'silence-test', 'conflict-test'];
    const answeredIds = responses.map((r) => r.scenarioId);
    
    if (profile?.onboarded) {
      // Create virtual responses for onboarding scenarios if not already answered
      onboardingScenarioIds.forEach((scenarioId) => {
        if (!answeredIds.includes(scenarioId)) {
          // These are considered answered during onboarding
          // We'll mark them as answered in the frontend logic
        }
      });
    }

    return NextResponse.json({ 
      responses,
      onboardingCompleted: profile?.onboarded || false,
      hasAnsweredToday,
      lastVibeCheckDate: profile?.lastVibeCheckDate || null,
    });
  } catch (error: any) {
    console.error('Error fetching vibe check responses:', error);
    return NextResponse.json(
      { error: 'Failed to fetch responses' },
      { status: 500 }
    );
  }
}

