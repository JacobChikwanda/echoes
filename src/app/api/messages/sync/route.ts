import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import { runProgressiveAnalysis } from '@/lib/progressive-analysis';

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

    const { targetPersonaId, messages } = await request.json();

    if (!targetPersonaId || !Array.isArray(messages)) {
      return NextResponse.json(
        { error: 'Invalid request data' },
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

    // Get existing messages to prevent duplicates based on timestamp
    const existingMessages = await prisma.message.findMany({
      where: { targetPersonaId },
      select: { createdAt: true, text: true },
    });

    // Create a set of existing message signatures (timestamp + text) for duplicate detection
    const existingSignatures = new Set(
      existingMessages.map(m => `${m.createdAt.getTime()}_${m.text.substring(0, 50)}`)
    );

    // Create messages with parsed timestamps and isFromUser flag
    const now = new Date();
    const messagesToCreate = messages
      .map((msg: any) => {
        if (!msg.timestamp) {
          console.warn(`Message without timestamp: "${msg.text?.substring(0, 50) || 'unknown'}..." - using current time`);
        }
        const timestamp = msg.timestamp ? new Date(msg.timestamp) : now;
        const signature = `${timestamp.getTime()}_${msg.text?.substring(0, 50) || ''}`;
        
        // Skip if duplicate (same timestamp + text prefix)
        if (existingSignatures.has(signature)) {
          return null;
        }

        return {
          targetPersonaId,
          sender: msg.sender,
          text: msg.text,
          isFromUser: msg.isFromUser ?? false, // Use isFromUser flag
          metadata: msg.metadata ? JSON.stringify(msg.metadata) : null,
          createdAt: timestamp, // Use parsed timestamp from WhatsApp format
        };
      })
      .filter((msg: any) => msg !== null); // Remove duplicates

    const created = await prisma.message.createMany({
      data: messagesToCreate,
      skipDuplicates: true,
    });

    // Trigger progressive analysis in background after successful sync
    if (created.count > 0) {
      (async () => {
        try {
          // Get identity mapping from persona
          const personaWithMapping = await prisma.targetPersona.findFirst({
            where: { id: targetPersonaId },
            select: { userIdentityMapping: true },
          });
          
          let userAlias: string | undefined;
          let targetAlias: string | undefined;
          
          if (personaWithMapping?.userIdentityMapping) {
            const mapping = typeof personaWithMapping.userIdentityMapping === 'string'
              ? JSON.parse(personaWithMapping.userIdentityMapping)
              : personaWithMapping.userIdentityMapping;
            userAlias = mapping.user_alias;
            targetAlias = mapping.target_alias;
          }
          
          await runProgressiveAnalysis({
            targetPersonaId,
            personaName: persona.name,
            personaGoal: persona.goal || undefined,
            snapshotContext: persona.context || undefined,
            relationshipArc: undefined,
            userAlias,
            targetAlias,
          });
        } catch (error) {
          console.error('Error triggering progressive analysis after message sync:', error);
        }
      })();
    }

    return NextResponse.json({ success: true, count: created.count });
  } catch (error: any) {
    console.error('Error syncing messages:', error);
    return NextResponse.json(
      { error: 'Failed to sync messages' },
      { status: 500 }
    );
  }
}

