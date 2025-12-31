import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import { randomBytes } from 'crypto';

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

    let targetPersonaId: string | undefined;
    try {
      const body = await request.json();
      targetPersonaId = body.targetPersonaId;
    } catch {
      // No body provided, that's fine
    }

    // Generate a unique share token
    const shareToken = randomBytes(16).toString('hex');

    // Create share with optional expiration (7 days from now)
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    const share = await prisma.share.create({
      data: {
        userId: user.id,
        targetPersonaId: targetPersonaId || null,
        shareToken,
        expiresAt,
      },
    });

    return NextResponse.json({ success: true, shareToken: share.shareToken });
  } catch (error: any) {
    console.error('Error creating share:', error);
    return NextResponse.json(
      { error: 'Failed to create share' },
      { status: 500 }
    );
  }
}

