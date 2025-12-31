import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { prisma } from '@/lib/prisma';
import { analyzeMessages } from '@/lib/gemini';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';

const elevenlabs = process.env.ELEVENLABS_API_KEY
  ? new ElevenLabsClient({
      apiKey: process.env.ELEVENLABS_API_KEY,
    })
  : null;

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
    const { personaId, coachingNotes } = body as {
      personaId: string;
      coachingNotes: Array<{ messageId: string; audioScript: string }>;
    };

    if (!personaId || !coachingNotes || coachingNotes.length === 0) {
      return NextResponse.json(
        { error: 'personaId and coachingNotes are required' },
        { status: 400 }
      );
    }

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

    if (!elevenlabs) {
      return NextResponse.json(
        { error: 'ElevenLabs API key not configured' },
        { status: 500 }
      );
    }

    const serviceClient = createServiceClient();
    const audioUrls: Record<string, string> = {};

    // Generate 3-5 audio clips (10s each)
    for (const note of coachingNotes.slice(0, 5)) {
      try {
        const audio = await elevenlabs.textToSpeech.convert(
          'JBFqnCBsd6RMkjVDRZzb', // voice_id - Rachel voice
          {
            text: note.audioScript,
            modelId: 'eleven_multilingual_v2',
            outputFormat: 'mp3_44100_128',
          }
        );

        // Convert to buffer
        const chunks: Uint8Array[] = [];
        for await (const chunk of audio) {
          chunks.push(chunk);
        }
        const audioBuffer = Buffer.concat(chunks);

        // Save to storage
        const audioFileName = `coaching_${personaId}_${note.messageId}.mp3`;
        const { data: uploadData, error: uploadError } = await serviceClient.storage
          .from('echoes-audio')
          .upload(audioFileName, audioBuffer, {
            contentType: 'audio/mpeg',
            upsert: true,
          });

        if (!uploadError && uploadData) {
          // Get public URL
          const { data: urlData } = serviceClient.storage
            .from('echoes-audio')
            .getPublicUrl(audioFileName);
          
          audioUrls[note.messageId] = urlData.publicUrl;
        }
      } catch (error) {
        console.error(`Error generating audio for message ${note.messageId}:`, error);
      }
    }

    return NextResponse.json({ audioUrls });
  } catch (error: any) {
    console.error('Error generating coaching notes:', error);
    return NextResponse.json(
      { error: 'Failed to generate coaching notes' },
      { status: 500 }
    );
  }
}

