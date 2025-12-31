import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { prisma } from '@/lib/prisma';
import { GoogleGenAI } from '@google/genai';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';

const ai = new GoogleGenAI({});
const elevenlabs = process.env.ELEVENLABS_API_KEY
  ? new ElevenLabsClient({
      apiKey: process.env.ELEVENLABS_API_KEY,
    })
  : null;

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

    // Get user profile to check last global update date
    const profile = await prisma.profile.findUnique({
      where: { id: user.id },
      select: { lastGlobalUpdateAt: true },
    });

    // Fetch all personas
    const personas = await prisma.targetPersona.findMany({
      where: { userId: user.id },
    });

    // Check if user has any connections
    if (personas.length === 0) {
      return NextResponse.json({
        error: 'NO_CONNECTIONS',
        message: 'No active connections yet. Add a connection to get started!',
        summary: null,
        audioUrl: null,
      });
    }

    // Check 7-day limit
    const now = new Date();
    const lastUpdate = profile?.lastGlobalUpdateAt;
    
    if (lastUpdate) {
      const daysSinceLastUpdate = Math.floor(
        (now.getTime() - new Date(lastUpdate).getTime()) / (1000 * 60 * 60 * 24)
      );
      
      if (daysSinceLastUpdate < 7) {
        const daysRemaining = 7 - daysSinceLastUpdate;
        return NextResponse.json({
          error: 'TOO_SOON',
          message: `Global update available in ${daysRemaining} day${daysRemaining > 1 ? 's' : ''}.`,
          daysRemaining,
          summary: null,
          audioUrl: null,
        });
      }
    }

    // Fetch latest analysis for each persona
    const personasWithAnalysis = await Promise.all(
      personas.map(async (persona) => {
        const latestAnalysis = await prisma.analysisHistory.findFirst({
          where: { targetPersonaId: persona.id },
          orderBy: { timestamp: 'desc' },
        });
        return {
          ...persona,
          analysisHistory: latestAnalysis ? [latestAnalysis] : [],
        };
      })
    );

    // Build summary of all connections
    const connectionSummaries = personasWithAnalysis.map((persona) => {
      const latestAnalysis = persona.analysisHistory[0];
      return {
        name: persona.name,
        currentVibe: latestAnalysis?.currentVibe || 'Building connection',
        energyLevel: latestAnalysis?.personalitySnapshot
          ? (latestAnalysis.personalitySnapshot as any).energyLevel || 50
          : 50,
        relationshipArc: latestAnalysis?.relationshipArc || null,
      };
    });

    // Generate AI summary
    const summaryPrompt = `Summarize the status of these relationships in a brief, actionable way:
${connectionSummaries.map((c) => `- ${c.name}: ${c.currentVibe} (Energy: ${c.energyLevel}/100)`).join('\n')}

Provide a 2-3 sentence summary that tells the user who to focus on today and why.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: summaryPrompt,
    });

    const summary = response.text;

    // Check for cached briefing (7-day window)
    const briefingDate = now.toISOString().split('T')[0];
    const briefingFileName = `global_brief_${user.id}_${briefingDate}.mp3`;
    const serviceClient = createServiceClient();

    const { data: existingBriefing } = await serviceClient.storage
      .from('echoes-audio')
      .list('', { search: briefingFileName });

    let audioUrl: string | null = null;

    if (existingBriefing && existingBriefing.length > 0) {
      // Return existing briefing URL
      const { data: urlData } = serviceClient.storage
        .from('echoes-audio')
        .getPublicUrl(briefingFileName);
      audioUrl = urlData.publicUrl;
    } else if (elevenlabs) {
      // Generate new briefing
      const audio = await elevenlabs.textToSpeech.convert(
        'JBFqnCBsd6RMkjVDRZzb',
        {
          text: summary,
          modelId: 'eleven_multilingual_v2',
          outputFormat: 'mp3_44100_128',
        }
      );

      const chunks: Uint8Array[] = [];
      for await (const chunk of audio) {
        chunks.push(chunk);
      }
      const audioBuffer = Buffer.concat(chunks);

      const { data: uploadData, error: uploadError } = await serviceClient.storage
        .from('echoes-audio')
        .upload(briefingFileName, audioBuffer, {
          contentType: 'audio/mpeg',
          upsert: true,
        });

      if (!uploadError && uploadData) {
        const { data: urlData } = serviceClient.storage
          .from('echoes-audio')
          .getPublicUrl(briefingFileName);
        audioUrl = urlData.publicUrl;
        
        // Update lastGlobalUpdateAt in profile
        await prisma.profile.update({
          where: { id: user.id },
          data: { lastGlobalUpdateAt: now },
        });
      }
    }

    return NextResponse.json({ 
      summary, 
      audioUrl,
      generatedAt: now.toISOString(),
    });
  } catch (error: any) {
    console.error('Error generating global update:', error);
    return NextResponse.json(
      { error: 'Failed to generate global update' },
      { status: 500 }
    );
  }
}

