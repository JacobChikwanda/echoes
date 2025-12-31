import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';

type AttachmentStyle = 'SECURE' | 'ANXIOUS' | 'AVOIDANT';
type CommunicationStyle = 'ASSERTIVE' | 'DIRECT' | 'RESERVED' | 'PASSIVE_AGGRESSIVE';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (!user || authError) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { name, attachment, commStyle } = body as {
      name?: string;
      attachment: AttachmentStyle;
      commStyle: CommunicationStyle;
    };

    // Validate attachment style
    const validAttachmentStyles: AttachmentStyle[] = ['SECURE', 'ANXIOUS', 'AVOIDANT'];
    if (!validAttachmentStyles.includes(attachment)) {
      return NextResponse.json(
        { error: 'Invalid attachment style' },
        { status: 400 }
      );
    }

    // Validate communication style
    const validCommStyles: CommunicationStyle[] = ['ASSERTIVE', 'DIRECT', 'RESERVED', 'PASSIVE_AGGRESSIVE'];
    if (!validCommStyles.includes(commStyle)) {
      return NextResponse.json(
        { error: 'Invalid communication style' },
        { status: 400 }
      );
    }

    // Check if email is confirmed
    const profile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { emailConfirmed: true },
    });

    if (!profile?.emailConfirmed) {
      return NextResponse.json(
        { error: 'Please confirm your email before completing onboarding' },
        { status: 403 }
      );
    }

    // Get current profile to preserve name if not provided (retaking assessment)
    const currentProfile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { name: true },
    });

    // Update profile with name (use existing if not provided), personality traits, and mark as onboarded
    await prisma.profile.update({
      where: { id: user.id },
      data: {
        name: name || currentProfile?.name || undefined,
        attachment,
        commStyle,
        onboarded: true,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error completing onboarding:', error);
    return NextResponse.json(
      { error: 'Failed to complete onboarding' },
      { status: 500 }
    );
  }
}

