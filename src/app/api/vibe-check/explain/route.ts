import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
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
    const { socialStyle, scenario, selectedOption, optionValue, voiceGender } = body as {
      socialStyle: string;
      scenario: string;
      selectedOption: string;
      optionValue: string;
      voiceGender?: 'Male' | 'Female';
    };

    // Get user profile to determine voice preference
    const { prisma } = await import('@/lib/prisma');
    const profile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { gender: true },
    });

    // Use provided voiceGender or infer from user's gender preference
    const preferredVoice = voiceGender || profile?.gender || 'Female';
    
    // ElevenLabs voice IDs: 
    // Male voice: 'JBFqnCBsd6RMkjVDRZzb' (or use a specific male voice ID)
    // Female voice: 'JBFqnCBsd6RMkjVDRZzb' (default - you may want to use a different female voice ID)
    // For now, using the same voice ID, but you can replace with different IDs for male/female
    const voiceId = 'JBFqnCBsd6RMkjVDRZzb'; // Default voice - replace with gender-specific IDs if needed

    if (!elevenlabs) {
      return NextResponse.json(
        { error: 'ElevenLabs API key not configured' },
        { status: 500 }
      );
    }

    // Generate explanation script based on selection
    const explanations: Record<string, string> = {
      secure: `Your choice of "${selectedOption}" reflects a secure attachment style. You trust that relationships can handle space and don't immediately assume the worst. This shows emotional stability and confidence in your connections.`,
      anxious: `Your response "${selectedOption}" suggests an anxious attachment pattern. You're highly attuned to relationship signals and may worry about rejection. This sensitivity can be a strength in reading others, but remember to give people the benefit of the doubt.`,
      avoidant: `Choosing "${selectedOption}" indicates an avoidant approach. You're self-reliant and prefer not to overthink social situations. While independence is valuable, don't miss opportunities for deeper connection by always keeping your guard up.`,
    };

    const explanation = explanations[optionValue] || `Your choice shows a unique perspective on relationships. As a ${socialStyle}, you navigate social situations in your own way.`;

    // Generate audio with selected voice
    const audio = await elevenlabs.textToSpeech.convert(
      voiceId,
      {
        text: explanation,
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

    // Save audio to Supabase Storage and get URL
    const serviceClient = createServiceClient();
    const audioFileName = `vibe-check_${user.id}_${Date.now()}.mp3`;
    
    let audioUrl: string | null = null;
    try {
      const { data: uploadData, error: uploadError } = await serviceClient.storage
        .from('echoes-audio')
        .upload(audioFileName, audioBuffer, {
          contentType: 'audio/mpeg',
          upsert: false,
        });

      if (!uploadError && uploadData) {
        const { data: urlData } = serviceClient.storage
          .from('echoes-audio')
          .getPublicUrl(audioFileName);
        audioUrl = urlData.publicUrl;
      }
    } catch (error) {
      console.error('Error uploading audio:', error);
    }

    return new NextResponse(audioBuffer, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'X-Audio-Url': audioUrl || '',
      },
    });
  } catch (error: any) {
    console.error('Error generating vibe check explanation:', error);
    return NextResponse.json(
      { error: 'Failed to generate explanation' },
      { status: 500 }
    );
  }
}

