import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { prisma } from '@/lib/prisma';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { GoogleGenAI } from '@google/genai';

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

    // Check if user has answered today
    const profile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { lastVibeCheckDate: true, gender: true },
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

    if (!hasAnsweredToday) {
      return NextResponse.json(
        { error: 'No vibe check answered today. Please answer today\'s question first.' },
        { status: 400 }
      );
    }

    // Get today's response
    const todayResponse = await prisma.vibeCheckResponse.findFirst({
      where: {
        userId: user.id,
        answeredAt: {
          gte: today,
        },
      },
      orderBy: { answeredAt: 'desc' },
    });

    if (!todayResponse) {
      return NextResponse.json(
        { error: 'No response found for today' },
        { status: 404 }
      );
    }

    // Check if daily audio already exists
    const serviceClient = createServiceClient();
    const todayStr = today.toISOString().split('T')[0];
    const dailyAudioFileName = `vibe-check-daily_${user.id}_${todayStr}.mp3`;

    const { data: existingAudio } = await serviceClient.storage
      .from('echoes-audio')
      .list('', { search: dailyAudioFileName });

    if (existingAudio && existingAudio.length > 0) {
      // Return existing audio URL
      const { data: urlData } = serviceClient.storage
        .from('echoes-audio')
        .getPublicUrl(dailyAudioFileName);
      return NextResponse.json({
        audioUrl: urlData.publicUrl,
        cached: true,
      });
    }

    // Generate daily summary audio
    // Get all responses from today to create a comprehensive summary
    const todayResponses = await prisma.vibeCheckResponse.findMany({
      where: {
        userId: user.id,
        answeredAt: {
          gte: today,
        },
      },
      orderBy: { answeredAt: 'asc' },
    });

    // Generate a simple, friendly summary of today's vibe check
    const summaryPrompt = `Create a simple, friendly audio script (300-500 characters) summarizing today's vibe check responses.

User answered ${todayResponses.length} question${todayResponses.length > 1 ? 's' : ''} today:
${todayResponses.map((r, i) => `${i + 1}. ${r.question} - They chose: ${r.selectedOption}`).join('\n')}

Create a warm, encouraging summary that:
1. Acknowledges their reflection
2. Highlights key insights in simple, plain language
3. Offers gentle encouragement
4. Uses everyday words that anyone can understand

Keep it friendly, supportive, and easy to follow. No complex terms.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: summaryPrompt,
    });

    let script = (response.text || '').trim();
    if (script.length > 500) {
      script = script.substring(0, 497) + '...';
    }

    if (!elevenlabs) {
      return NextResponse.json(
        { error: 'ElevenLabs API key not configured' },
        { status: 500 }
      );
    }

    // Generate audio with user's preferred voice gender
    const voiceId = profile?.gender === 'Male' 
      ? 'JBFqnCBsd6RMkjVDRZzb' // Male voice
      : 'EXAVITQu4vr4xnSDxMaL'; // Female voice

    const audio = await elevenlabs.textToSpeech.convert(
      voiceId,
      {
        text: script,
        modelId: 'eleven_multilingual_v2',
        outputFormat: 'mp3_44100_128',
      }
    );

    const chunks: Uint8Array[] = [];
    for await (const chunk of audio) {
      chunks.push(chunk);
    }
    const audioBuffer = Buffer.concat(chunks);

    // Upload to Supabase Storage
    const { error: uploadError } = await serviceClient.storage
      .from('echoes-audio')
      .upload(dailyAudioFileName, audioBuffer, {
        contentType: 'audio/mpeg',
        upsert: true,
      });

    if (uploadError) {
      console.error('Error uploading daily audio:', uploadError);
      return NextResponse.json(
        { error: 'Failed to upload audio' },
        { status: 500 }
      );
    }

    const { data: urlData } = serviceClient.storage
      .from('echoes-audio')
      .getPublicUrl(dailyAudioFileName);

    return NextResponse.json({
      audioUrl: urlData.publicUrl,
      cached: false,
    });
  } catch (error: any) {
    console.error('Error generating daily vibe check audio:', error);
    return NextResponse.json(
      { error: 'Failed to generate daily audio' },
      { status: 500 }
    );
  }
}

