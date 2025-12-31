import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';

/**
 * Cleanup endpoint to fix signal/tagType mismatches in existing messages
 * This fixes messages where:
 * - tagType: "green-flag" or "coaching-note" but signal is not null
 * - tagType: "opportunity" but signal is not "missed-dive"
 * - tagType: "red-flag" but signal is not "red-flag"
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { targetPersonaId } = await request.json();
    if (!targetPersonaId) {
      return NextResponse.json({ error: 'targetPersonaId is required' }, { status: 400 });
    }

    // Verify user owns this persona
    const persona = await prisma.targetPersona.findFirst({
      where: {
        id: targetPersonaId,
        userId: session.user.id,
      },
    });

    if (!persona) {
      return NextResponse.json({ error: 'Persona not found' }, { status: 404 });
    }

    // Get all messages for this persona with metadata
    const messages = await prisma.message.findMany({
      where: {
        targetPersonaId,
        metadata: { not: null },
      },
    });

    let fixed = 0;
    let errors = 0;

    for (const msg of messages) {
      try {
        if (!msg.metadata) continue;
        
        const metadata = JSON.parse(msg.metadata);
        const tagType = metadata.tagType;

        if (!tagType) continue;

        let shouldUpdate = false;
        let newSignal: string | null = null;

        // Fix green flags and coaching notes - should have signal: null
        if (tagType === 'green-flag' || tagType === 'coaching-note') {
          if (msg.signal !== null) {
            newSignal = null;
            shouldUpdate = true;
          }
        }
        // Fix opportunities - should have signal: "missed-dive"
        else if (tagType === 'opportunity') {
          if (msg.signal !== 'missed-dive') {
            newSignal = 'missed-dive';
            shouldUpdate = true;
          }
        }
        // Fix red flags - should have signal: "red-flag"
        else if (tagType === 'red-flag') {
          if (msg.signal !== 'red-flag') {
            newSignal = 'red-flag';
            shouldUpdate = true;
          }
        }

        if (shouldUpdate) {
          await prisma.message.update({
            where: { id: msg.id },
            data: { signal: newSignal as any },
          });
          fixed++;
        }
      } catch (error) {
        console.error(`Error fixing message ${msg.id}:`, error);
        errors++;
      }
    }

    return NextResponse.json({
      success: true,
      total: messages.length,
      fixed,
      errors,
    });
  } catch (error: any) {
    console.error('Error fixing signals:', error);
    return NextResponse.json(
      { error: 'Failed to fix signals', details: error.message },
      { status: 500 }
    );
  }
}

