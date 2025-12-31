import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { prisma } from '@/lib/prisma';
import { analyzeMessages } from '@/lib/gemini';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { hashText, getCachedAudioUrl, checkDailyAudioLimit } from '@/lib/audio-cache';

const elevenlabs = new ElevenLabsClient({
  apiKey: process.env.ELEVENLABS_API_KEY,
});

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

    const { searchParams } = new URL(request.url);
    const personaId = searchParams.get('personaId');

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
      select: {
        goal: true,
      },
    });

    if (!persona) {
      return NextResponse.json({ error: 'Persona not found' }, { status: 404 });
    }

    // Get messages and analyze to generate text hash
    const messages = await prisma.message.findMany({
      where: { targetPersonaId: personaId },
      orderBy: { createdAt: 'asc' },
      take: 50,
      select: {
        text: true,
        sender: true,
      },
    });

    if (messages.length === 0) {
      return NextResponse.json(
        { error: 'No messages found for analysis' },
        { status: 400 }
      );
    }

    // Analyze with goal context
    const analysis = await analyzeMessages(
      messages.map((m) => ({ text: m.text, sender: m.sender })),
      persona.goal || undefined
    );

    const voiceScript = analysis.voiceScript || analysis.recentSignal || 'No insights available yet.';
    
    // Generate hash of the script for caching
    const scriptHash = hashText(voiceScript);
    
    // Step 1: Check cache first
    const cachedUrl = await getCachedAudioUrl(personaId, scriptHash);
    if (cachedUrl) {
      // Return cached audio
      const serviceClient = createServiceClient();
      const fileName = cachedUrl.split('/').pop() || `analysis_${personaId}.mp3`;
      
      const { data: audioData, error: downloadError } = await serviceClient.storage
        .from('echoes-audio')
        .download(fileName);

      if (!downloadError && audioData) {
        const arrayBuffer = await audioData.arrayBuffer();
        return new NextResponse(arrayBuffer, {
          headers: {
            'Content-Type': 'audio/mpeg',
            'Content-Disposition': `attachment; filename="${fileName}"`,
            'X-Cached': 'true',
          },
        });
      }
    }

    // Step 2: Check daily limit before generating
    const limitCheck = await checkDailyAudioLimit(personaId);
    if (!limitCheck.canGenerate) {
      return NextResponse.json(
        { 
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

    // Step 3: Generate new audio with ElevenLabs
    // Truncate script to 150 characters
    const truncatedScript = voiceScript.length > 150 
      ? voiceScript.substring(0, 147) + '...'
      : voiceScript;

    const audio = await elevenlabs.textToSpeech.convert(
      'JBFqnCBsd6RMkjVDRZzb', // voice_id - Rachel voice
      {
        text: truncatedScript,
        modelId: 'eleven_multilingual_v2',
        outputFormat: 'mp3_44100_128',
      }
    );

    // Convert audio stream to buffer
    const chunks: Uint8Array[] = [];
    for await (const chunk of audio) {
      chunks.push(chunk);
    }
    const audioBuffer = Buffer.concat(chunks);

    // Save to Supabase Storage using service role
    const serviceClient = createServiceClient();
    const audioFileName = `analysis_${personaId}_${scriptHash.substring(0, 8)}.mp3`;
    
    const { error: uploadError } = await serviceClient.storage
      .from('echoes-audio')
      .upload(audioFileName, audioBuffer, {
        contentType: 'audio/mpeg',
        upsert: true,
      });

    if (uploadError) {
      console.error('Error uploading audio:', uploadError);
      // Still return the audio even if upload fails
    } else {
      // Update analysis history with audio URL and hash
      const latestAnalysis = await prisma.analysisHistory.findFirst({
        where: { targetPersonaId: personaId },
        orderBy: { timestamp: 'desc' },
      });

      if (latestAnalysis) {
        const { data: urlData } = serviceClient.storage
          .from('echoes-audio')
          .getPublicUrl(audioFileName);

        await prisma.analysisHistory.update({
          where: { id: latestAnalysis.id },
          data: {
            audioUrl: urlData.publicUrl,
            analysisTextHash: scriptHash,
          },
        });
      }
    }

    // Return the audio
    return new NextResponse(audioBuffer, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Disposition': `attachment; filename="${audioFileName}"`,
        'X-Cached': 'false',
      },
    });
  } catch (error: any) {
    console.error('Error getting audio analysis:', error);
    return NextResponse.json(
      { error: 'Failed to get audio analysis' },
      { status: 500 }
    );
  }
}

