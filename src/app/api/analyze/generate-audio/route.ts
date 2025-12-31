import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createServiceClient } from '@/lib/supabase/service';
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({});

// Helper function to generate comprehensive audio script (extracted from analyze route)
async function generateComprehensiveAudioScript(
  personaName: string,
  enrichedAnalysis: any,
  taggedMessages: any[]
): Promise<string> {
  try {
    // Group insights by type
    const redFlags = taggedMessages.filter((t: any) => t.tagType === 'red-flag').map((t: any) => t.insight).filter(Boolean);
    const greenFlags = taggedMessages.filter((t: any) => t.tagType === 'green-flag').map((t: any) => t.insight).filter(Boolean);
    const opportunities = taggedMessages.filter((t: any) => t.tagType === 'opportunity').map((t: any) => t.insight).filter(Boolean);
    const coachingNotes = taggedMessages.filter((t: any) => t.tagType === 'coaching-note').map((t: any) => t.insight).filter(Boolean);

    // Extract personality insights from snapshot
    const personalitySnapshot = enrichedAnalysis.personalitySnapshot || {};
    const communicationStyle = personalitySnapshot.communicationStyle || 'Not yet analyzed';
    const emotionalPatterns = personalitySnapshot.emotionalPatterns || 'Not yet analyzed';
    const interests = Array.isArray(personalitySnapshot.interests) ? personalitySnapshot.interests : [];
    const responsePatterns = personalitySnapshot.responsePatterns || 'Not yet analyzed';

    const prompt = `Generate a comprehensive, easy-to-understand audio script (600-900 characters) for analyzing conversations with ${personaName}.

IMPORTANT: Use simple, plain language that anyone can understand. Avoid complex words, jargon, or technical terms. Write as if you're talking to a friend in a casual, friendly way. Make it clear and easy to follow.

Context:
- Recent Signal: ${enrichedAnalysis.recentSignal || 'Building connection'}
- Rapport Score: ${enrichedAnalysis.rapportScore || 0} out of 100
- Relationship Arc: ${JSON.stringify(enrichedAnalysis.relationshipArc || {})}
- Action Plan: ${JSON.stringify(enrichedAnalysis.actionPlan || {})}

What We've Learned About ${personaName}:
- How They Talk: ${communicationStyle}
- How They Feel: ${emotionalPatterns}
- What They Like: ${interests.length > 0 ? interests.slice(0, 5).join(', ') : 'Not yet identified'}
- How They Respond: ${responsePatterns}

${redFlags.length > 0 ? `Things to Watch Out For (${redFlags.length}): ${redFlags.slice(0, 3).join('. ')}` : 'No concerns right now.'}
${greenFlags.length > 0 ? `Good Signs (${greenFlags.length}): ${greenFlags.slice(0, 3).join('. ')}` : 'No good signs yet.'}
${opportunities.length > 0 ? `Missed Chances (${opportunities.length}): ${opportunities.slice(0, 2).join('. ')}` : 'No missed chances.'}
${coachingNotes.length > 0 ? `Tips for You (${coachingNotes.length}): ${coachingNotes.slice(0, 2).join('. ')}` : ''}

Create a friendly, easy-to-understand script that:
1. Explains what's happening in the conversation in simple terms
2. Shares what you've learned about ${personaName} in plain language
3. Points out any concerns (red flags) if there are any, using simple words
4. Highlights the good things (green flags) that show things are going well
5. Suggests what to do next in a clear, simple way
6. Gives helpful tips for improvement
7. Explains where the relationship is right now
8. Tells you what to do next

Use everyday words. Be friendly and helpful. Make it feel like a friend giving you advice. Aim for 600-900 characters.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    let script = (response.text || '').trim();
    
    // Ensure it's between 600-900 characters
    if (script.length > 900) {
      script = script.substring(0, 897) + '...';
    } else if (script.length < 300) {
      const personalitySummary = personalitySnapshot.communicationStyle 
        ? `${personaName} communicates in a ${personalitySnapshot.communicationStyle} style. `
        : '';
      script = `${script} ${personalitySummary}${enrichedAnalysis.recentSignal || ''}. ${enrichedAnalysis.actionPlan?.tacticalMove || ''}. ${enrichedAnalysis.actionPlan?.goalProgress || ''}.`;
      if (script.length > 900) {
        script = script.substring(0, 897) + '...';
      }
    }

    return script;
  } catch (error) {
    console.error('Error generating comprehensive audio script:', error);
    return `${personaName}: ${enrichedAnalysis.recentSignal || 'Building connection'}. ${enrichedAnalysis.actionPlan?.tacticalMove || 'Continue the conversation naturally'}. ${enrichedAnalysis.actionPlan?.goalProgress || 'Building connection steadily'}.`;
  }
}

export async function POST(request: NextRequest) {
  try {
    const { targetPersonaId } = await request.json();
    
    if (!targetPersonaId) {
      return NextResponse.json({ error: 'targetPersonaId is required' }, { status: 400 });
    }
    
    // Check if analysis is complete
    const analysisHistory = await prisma.analysisHistory.findFirst({
      where: {
        targetPersonaId,
        analysisStatus: 'complete', // Only generate if complete
      },
      orderBy: { timestamp: 'desc' },
      include: {
        targetPersona: {
          select: {
            id: true,
            name: true,
            goal: true,
          },
        },
      },
    });
    
    if (!analysisHistory) {
      return NextResponse.json({ 
        success: false, 
        message: 'Analysis not complete yet' 
      });
    }
    
    // Check if audio already exists
    if (analysisHistory.dailyBriefingUrl) {
      return NextResponse.json({ 
        success: true, 
        audioUrl: analysisHistory.dailyBriefingUrl,
        message: 'Audio already exists' 
      });
    }
    
    if (!process.env.ELEVENLABS_API_KEY) {
      return NextResponse.json({ 
        error: 'ElevenLabs API key not configured' 
      }, { status: 500 });
    }
    
    // Get enriched analysis data for script generation
    const messages = await prisma.message.findMany({
      where: { targetPersonaId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        text: true,
        sender: true,
        signal: true,
        metadata: true,
        createdAt: true,
      },
    });
    
    // Build enriched analysis from messages
    const taggedMessages = messages
      .filter((msg: any) => msg.signal || msg.metadata)
      .map((msg: any) => {
        let tagType: string = 'coaching-note';
        let insight: string = '';
        
        if (msg.signal === 'red-flag') {
          tagType = 'red-flag';
        } else if (msg.signal === 'missed-dive') {
          tagType = 'opportunity';
        }
        
        if (msg.metadata) {
          try {
            const parsed = typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata;
            insight = parsed.reason || parsed.suggestion || parsed.insight || '';
            tagType = parsed.tagType || tagType;
          } catch (e) {
            // Ignore parse errors
          }
        }
        
        return {
          messageId: msg.id,
          tagType,
          insight,
        };
      });
    
    // Extract rapportScore from personalitySnapshot if available
    const personalitySnapshot = analysisHistory.personalitySnapshot as any || {};
    const rapportScore = personalitySnapshot.rapportScore || 0;
    
    const enrichedAnalysis = {
      rapportScore,
      recentSignal: analysisHistory.currentVibe || 'Building connection',
      relationshipArc: analysisHistory.relationshipArc || {},
      actionPlan: analysisHistory.actionPlan || {},
      personalitySnapshot,
      taggedMessages,
    };
    
    const personaName = analysisHistory.targetPersona?.name || 'Unknown';
    
    // Generate comprehensive audio script
    const comprehensiveScript = await generateComprehensiveAudioScript(
      personaName,
      enrichedAnalysis,
      taggedMessages
    );
    
    // Generate audio with ElevenLabs
    const serviceClient = createServiceClient();
    const elevenlabs = new ElevenLabsClient({
      apiKey: process.env.ELEVENLABS_API_KEY,
    });
    
    const audio = await elevenlabs.textToSpeech.convert(
      'JBFqnCBsd6RMkjVDRZzb',
      {
        text: comprehensiveScript,
        modelId: 'eleven_multilingual_v2',
        outputFormat: 'mp3_44100_128',
      }
    );
    
    const chunks: Uint8Array[] = [];
    // @ts-expect-error - ReadableStream is async iterable at runtime
    for await (const chunk of audio) {
      chunks.push(chunk);
    }
    const audioBuffer = Buffer.concat(chunks);
    
    const today = new Date().toISOString().split('T')[0];
    const comprehensiveAudioFileName = `comprehensive_analysis_${targetPersonaId}_${today}.mp3`;
    
    const { error: uploadError } = await serviceClient.storage
      .from('echoes-audio')
      .upload(comprehensiveAudioFileName, audioBuffer, {
        contentType: 'audio/mpeg',
        upsert: true,
      });
    
    if (uploadError) {
      console.error('Error uploading comprehensive audio:', uploadError);
      return NextResponse.json({ 
        error: 'Failed to upload audio' 
      }, { status: 500 });
    }
    
    const { data: urlData } = serviceClient.storage
      .from('echoes-audio')
      .getPublicUrl(comprehensiveAudioFileName);
    
    if (!urlData?.publicUrl) {
      return NextResponse.json({ 
        error: 'Failed to get audio URL' 
      }, { status: 500 });
    }
    
    // Update analysis history with audio URL
    await prisma.analysisHistory.update({
      where: { id: analysisHistory.id },
      data: { dailyBriefingUrl: urlData.publicUrl },
    });
    
    console.log(`Comprehensive audio generated for ${personaName}: ${comprehensiveScript.length} chars`);
    
    return NextResponse.json({ 
      success: true, 
      audioUrl: urlData.publicUrl 
    });
  } catch (error: any) {
    console.error('Error generating audio:', error);
    return NextResponse.json({ 
      error: 'Failed to generate audio',
      details: error.message 
    }, { status: 500 });
  }
}

