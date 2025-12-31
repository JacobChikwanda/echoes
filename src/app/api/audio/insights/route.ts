import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { prisma } from '@/lib/prisma';
import { GoogleGenAI } from '@google/genai';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { hashText, getCachedAudioUrl, checkDailyAudioLimit } from '@/lib/audio-cache';

const ai = new GoogleGenAI({});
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
    const { personaId, energyLevel, warmthLevel, nextLikelyMove, actionPlan } = body as {
      personaId: string;
      energyLevel: number;
      warmthLevel: number;
      nextLikelyMove: string;
      actionPlan?: {
        tacticalMove: string;
        energyAdjustment: string;
        goalProgress: string;
      };
    };

    if (!personaId) {
      return NextResponse.json(
        { error: 'personaId is required' },
        { status: 400 }
      );
    }

    // Verify persona belongs to user
    const persona = await prisma.targetPersona.findFirst({
      where: {
        id: personaId,
        userId: user.id,
      },
      select: { name: true },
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

    // Generate smart audio insight script (keep under 150 characters)
    const insightScript = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Generate a punchy, tactical audio script for ${persona.name}. Energy: ${energyLevel}/100. Warmth: ${warmthLevel}/100. ${nextLikelyMove}. ${actionPlan ? `${actionPlan.tacticalMove}.` : ''} Be brief, actionable, under 150 characters. No fluff.`,
    });

    let script = insightScript.text.trim();
    
    // Enforce 150 character limit
    if (script.length > 150) {
      script = script.substring(0, 147) + '...';
    }

    // Step 1: Check cache first
    const scriptHash = hashText(script);
    const cachedUrl = await getCachedAudioUrl(personaId, scriptHash);
    
    if (cachedUrl) {
      return NextResponse.json({
        success: true,
        audioUrl: cachedUrl,
        script,
        cached: true,
      });
    }

    // Step 2: Check daily limit
    const limitCheck = await checkDailyAudioLimit(personaId);
    if (!limitCheck.canGenerate) {
      return NextResponse.json(
        {
          success: false,
          error: 'Daily audio limit reached',
          limit: limitCheck.limit,
          countToday: limitCheck.countToday,
        },
        { status: 429 }
      );
    }

    if (!elevenlabs) {
      return NextResponse.json(
        { error: 'ElevenLabs API key not configured' },
        { status: 500 }
      );
    }

    // Step 3: Generate new audio
    const audio = await elevenlabs.textToSpeech.convert(
      'JBFqnCBsd6RMkjVDRZzb', // Default voice
      {
        text: script,
        modelId: 'eleven_multilingual_v2',
        outputFormat: 'mp3_44100_128',
      }
    );

    // Convert to buffer (handle both stream and array buffer)
    let audioBuffer: Buffer;
    if (audio instanceof ReadableStream) {
      const chunks: Uint8Array[] = [];
      for await (const chunk of audio) {
        chunks.push(chunk);
      }
      audioBuffer = Buffer.concat(chunks);
    } else {
      audioBuffer = Buffer.from(await audio.arrayBuffer());
    }

    // Save to Supabase Storage with hash in filename
    const serviceClient = createServiceClient();
    const fileName = `insights_${personaId}_${scriptHash.substring(0, 8)}.mp3`;

    const { error: uploadError } = await serviceClient.storage
      .from('echoes-audio')
      .upload(fileName, audioBuffer, {
        contentType: 'audio/mpeg',
        upsert: true,
      });

    if (uploadError) {
      console.error('Error uploading audio:', uploadError);
      return NextResponse.json(
        { error: 'Failed to save audio' },
        { status: 500 }
      );
    }

    const { data: urlData } = serviceClient.storage
      .from('echoes-audio')
      .getPublicUrl(fileName);

    // Update latest analysis with audio URL and hash
    const latestAnalysis = await prisma.analysisHistory.findFirst({
      where: { targetPersonaId: personaId },
      orderBy: { timestamp: 'desc' },
    });

    if (latestAnalysis) {
      await prisma.analysisHistory.update({
        where: { id: latestAnalysis.id },
        data: {
          audioUrl: urlData.publicUrl,
          analysisTextHash: scriptHash,
        },
      });
    }

    return NextResponse.json({
      success: true,
      audioUrl: urlData.publicUrl,
      script,
      cached: false,
    });
  } catch (error: any) {
    console.error('Error generating audio insights:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to generate audio insights' },
      { status: 500 }
    );
  }
}

