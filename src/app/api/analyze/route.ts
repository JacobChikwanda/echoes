import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import { analyzeMessages } from '@/lib/gemini';
import { hashText, hasNewMessages } from '@/lib/audio-cache';
import { GoogleGenAI } from '@google/genai';
import { runProgressiveAnalysis, getAnalysisLockStatus } from '@/lib/progressive-analysis';

const ai = new GoogleGenAI({});

// Helper function to extract engine data from latest analysisHistory
async function extractEngineDataFromHistory(targetPersonaId: string, enrichedAnalysis: any): Promise<any> {
  let engineData: any = {};
  try {
    // Always fetch the LATEST analysisHistory record to get progressive analysis results
    // @ts-expect-error
    const latestAnalysisHistory = await prisma.analysisHistory.findFirst({
      where: { targetPersonaId },
      orderBy: { timestamp: 'desc' },
      select: {
        personalitySnapshot: true,
        actionPlan: true,
        relationshipArc: true,
        currentVibe: true,
      },
    });
    
    if (latestAnalysisHistory) {
      const snapshot = latestAnalysisHistory.personalitySnapshot;
      if (typeof snapshot === 'object' && snapshot !== null) {
        // Extract data from new engines stored in personalitySnapshot
        engineData = {
          // Time Insights (if stored)
          timeInsights: snapshot.timeInsights || null,
          // Learning Engine data
          keyLearnings: snapshot.keyLearnings || [],
          communicationPreferences: snapshot.communicationPreferences || null,
          emotionalProfile: snapshot.emotionalProfile || null,
          personalityEvolution: snapshot.personalityEvolution || null,
          // Vibe Engine data (already in snapshot)
          vibe: snapshot.vibe || null,
          vibeTrend: snapshot.vibeTrend || null,
          vibeInsights: snapshot.vibeInsights || [],
          vibeRecommendation: snapshot.vibeRecommendation || null,
        };
      }
      
      // Extract Goal Progress from actionPlan
      if (latestAnalysisHistory.actionPlan && typeof latestAnalysisHistory.actionPlan === 'object') {
        const actionPlan = latestAnalysisHistory.actionPlan as any;
        engineData.goalProgress = actionPlan.goalProgress || null;
        engineData.nextSteps = actionPlan.nextSteps || [];
        engineData.obstacles = actionPlan.obstacles || [];
      }
      
      // Extract Next Move from actionPlan
      if (latestAnalysisHistory.actionPlan && typeof latestAnalysisHistory.actionPlan === 'object') {
        const actionPlan = latestAnalysisHistory.actionPlan as any;
        engineData.nextMoveDetails = actionPlan.nextMoveDetails || null;
        engineData.nextLikelyMove = actionPlan.nextLikelyMove || enrichedAnalysis?.nextLikelyMove || null;
        engineData.strategicOptions = actionPlan.strategicOptions || [];
        engineData.riskAssessment = actionPlan.riskAssessment || null;
        // Also extract tacticalMove if available
        engineData.tacticalMove = actionPlan.tacticalMove || actionPlan.nextMove || null;
      }
    }
  } catch (error) {
    console.error('Error extracting engine data from analysis history:', error);
  }
  
  return engineData;
}

// Helper function to generate comprehensive audio script using Gemini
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
    
    // Ensure it's between 600-900 characters (increased for personality insights)
    if (script.length > 900) {
      script = script.substring(0, 897) + '...';
    } else if (script.length < 300) {
      // If too short, add more context including personality insights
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
    // Fallback to simple script
    return `${personaName}: ${enrichedAnalysis.recentSignal || 'Building connection'}. ${enrichedAnalysis.actionPlan?.tacticalMove || 'Continue the conversation naturally'}. ${enrichedAnalysis.actionPlan?.goalProgress || 'Building connection steadily'}.`;
  }
}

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
    const { targetPersonaId, forceRefresh } = body as { targetPersonaId: string; forceRefresh?: boolean };
    
    // #region agent log
    fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:20',message:'API call received',data:{targetPersonaId,forceRefresh,forceRefreshType:typeof forceRefresh},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
    // #endregion

    if (!targetPersonaId) {
      return NextResponse.json(
        { error: 'targetPersonaId is required' },
        { status: 400 }
      );
    }

    // Verify persona belongs to user and get goal
    // @ts-expect-error - PrismaClient with adapter may not expose types correctly, but runtime works
    const persona = await prisma.targetPersona.findFirst({
      where: {
        id: targetPersonaId,
        userId: user.id,
      },
      select: {
        id: true,
        name: true,
        goal: true,
      },
    });

    if (!persona) {
      return NextResponse.json({ error: 'Persona not found' }, { status: 404 });
    }

    // Fetch latest analysis snapshot and relationship arc
    // Safety check: ensure analysisHistory is available (may need server restart after Prisma generate)
    let latestSnapshot = null;
    let previousSnapshot: any[] = [];
    
    try {
      // @ts-expect-error - PrismaClient with adapter may not expose types correctly, but runtime works
      if (prisma.analysisHistory) {
        // @ts-expect-error - PrismaClient with adapter may not expose types correctly, but runtime works
        latestSnapshot = await prisma.analysisHistory.findFirst({
          where: { targetPersonaId },
          orderBy: { timestamp: 'desc' },
        });

        // Fetch previous snapshot for comparison (to track arc)
        // @ts-expect-error - PrismaClient with adapter may not expose types correctly, but runtime works
        previousSnapshot = await prisma.analysisHistory.findMany({
          where: { targetPersonaId },
          orderBy: { timestamp: 'desc' },
          take: 2,
        });
      } else {
        console.warn('analysisHistory is not available. Please restart the dev server after running: pnpm prisma generate');
      }
    } catch (error: any) {
      console.error('Error fetching analysis history:', error);
      // Continue without snapshot - will create first analysis
    }

    // Check if we have a recent analysis and if messages haven't changed
    // Check if all engines are complete - if so, never trigger new analysis unless forceRefresh is true
    let allEnginesComplete = false;
    if (latestSnapshot?.enginesCompleted) {
      const enginesCompleted = typeof latestSnapshot.enginesCompleted === 'object' && latestSnapshot.enginesCompleted !== null
        ? latestSnapshot.enginesCompleted as Record<string, boolean>
        : {};
      const allEngines = ['persona', 'redFlag', 'coachingNotes', 'greenFlag', 'opportunity', 'timeInsights', 'learning', 'vibe', 'goalProgress', 'nextMove', 'stats', 'audioBriefing'];
      allEnginesComplete = allEngines.every(engine => enginesCompleted[engine] === true);
    }
    
    // Also check analysisStatus - if complete, engines are done
    if (!allEnginesComplete && latestSnapshot?.analysisStatus === 'complete') {
      allEnginesComplete = true;
    }

    // #region agent log
    fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:231',message:'Cache check start',data:{forceRefresh,forceRefreshType:typeof forceRefresh,allEnginesComplete,hasSnapshot:!!latestSnapshot,lastAnalyzedId:latestSnapshot?.lastAnalyzedMessageId},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
    // #endregion

    // Skip cache check if forceRefresh is true - always reanalyze on manual refresh
    // BUT: If all engines are complete and forceRefresh is false, never reanalyze
    let shouldReanalyze = forceRefresh === true && !allEnginesComplete;
    
    if (!shouldReanalyze && allEnginesComplete) {
      // All engines complete - return cached data without reanalyzing
      shouldReanalyze = false;
    } else if (!shouldReanalyze && latestSnapshot && latestSnapshot.lastAnalyzedMessageId) {
      // @ts-expect-error - PrismaClient with adapter may not expose types correctly, but runtime works
      const lastMessage = await prisma.message.findFirst({
        where: { targetPersonaId },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      
      // Only reanalyze if there are new messages
      if (lastMessage && lastMessage.id === latestSnapshot.lastAnalyzedMessageId) {
        shouldReanalyze = false;
        // Return cached immediately without fetching messages
      } else {
        shouldReanalyze = true;
      }
    } else if (!shouldReanalyze) {
      shouldReanalyze = true; // No snapshot exists, need to analyze
    }

    // Get messages - use progressive pagination for better coverage
    // For force refresh, analyze more messages; otherwise use recent messages for main analysis
    const messageLimit = forceRefresh ? 100 : 50; // Increased limits for progressive analysis
    // @ts-expect-error - PrismaClient with adapter may not expose types correctly, but runtime works
    const messages = await prisma.message.findMany({
      where: { targetPersonaId },
      orderBy: { createdAt: 'desc' },
      take: messageLimit,
      select: {
        text: true,
        sender: true,
        id: true,
        signal: true,
        metadata: true,
      },
    });

    if (messages.length === 0) {
      return NextResponse.json({
        redFlags: [],
        greenFlags: [],
        missedOpportunities: [],
        nextMove: 'Start a conversation to get insights',
        rapportScore: 0,
      });
    }

    // Reverse to get chronological order
    const reversedMessages = messages.reverse();
    
    // Get the last message ID for tracking
    const lastMessageId = reversedMessages[reversedMessages.length - 1]?.id || null;

    // If we have cached analysis and no new messages, return cached data
    if (!shouldReanalyze && latestSnapshot) {
      // Return cached analysis from the most recent snapshot
      // Reconstruct the response from stored data
      const cachedTaggedMessages = latestSnapshot.personalitySnapshot && 
        typeof latestSnapshot.personalitySnapshot === 'object' &&
        'taggedMessages' in latestSnapshot.personalitySnapshot
        ? (latestSnapshot.personalitySnapshot as any).taggedMessages
        : [];
      
      const cachedRapportScore = latestSnapshot.personalitySnapshot && 
        typeof latestSnapshot.personalitySnapshot === 'object' &&
        'rapportScore' in latestSnapshot.personalitySnapshot
          ? (latestSnapshot.personalitySnapshot as any).rapportScore
          : 0;
      
      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:123',message:'Returning cached data',data:{shouldReanalyze,hasSnapshot:!!latestSnapshot,cachedRapportScore,actionPlanGoalProgress:(latestSnapshot.actionPlan as any)?.goalProgress,taggedMessagesCount:cachedTaggedMessages.length},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'A'})}).catch(()=>{});
      // #endregion
      
      // Run cleanup for signal/tagType mismatches even when returning cached data
      // This ensures existing database records are fixed immediately
      (async () => {
        try {
          // #region agent log
          fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:247',message:'Starting cleanup from cached response',data:{targetPersonaId},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
          // #endregion
          
          // @ts-expect-error
          const allMessagesWithMetadata = await prisma.message.findMany({
            where: {
              targetPersonaId,
              metadata: { not: null },
            },
            select: { id: true, signal: true, metadata: true },
          });
          
          // #region agent log
          fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:255',message:'Found messages for cleanup',data:{totalMessages:allMessagesWithMetadata.length},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
          // #endregion
          
          let fixedCount = 0;
          const mismatches: Array<{id: string; signal: string | null; tagType: string}> = [];
          
          for (const msg of allMessagesWithMetadata) {
            if (!msg.metadata) continue;
            try {
              const metadata = JSON.parse(msg.metadata);
              const tagType = metadata.tagType;
              
              if (!tagType) continue;
              
              // Log all for debugging
              mismatches.push({ id: msg.id, signal: msg.signal, tagType });
              
              // #region agent log
              fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:270',message:'Checking message for cleanup',data:{messageId:msg.id,currentSignal:msg.signal,tagType,expectedSignal:tagType === 'green-flag' || tagType === 'coaching-note' ? 'null' : tagType === 'red-flag' ? 'red-flag' : tagType === 'opportunity' ? 'missed-dive' : 'unknown'},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
              // #endregion
              
              let shouldUpdate = false;
              let newSignal: string | null = null;
              
              // Fix green flags and coaching notes - should have signal: null
              // Check for both null and empty string (PostgreSQL can store empty strings)
              if (tagType === 'green-flag' || tagType === 'coaching-note') {
                if (msg.signal !== null && msg.signal !== '') {
                  newSignal = null;
                  shouldUpdate = true;
                  // #region agent log
                  fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:286',message:'Green flag/coaching note needs fix',data:{messageId:msg.id,currentSignal:msg.signal,newSignal:'null',tagType},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
                  // #endregion
                } else {
                  // #region agent log
                  fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:291',message:'Green flag/coaching note already correct',data:{messageId:msg.id,currentSignal:msg.signal,tagType},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
                  // #endregion
                }
              }
              // Fix opportunities - should have signal: "missed-dive"
              else if (tagType === 'opportunity') {
                if (msg.signal !== 'missed-dive') {
                  newSignal = 'missed-dive';
                  shouldUpdate = true;
                  // #region agent log
                  fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:297',message:'Opportunity needs fix',data:{messageId:msg.id,currentSignal:msg.signal,newSignal:'missed-dive',tagType},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
                  // #endregion
                } else {
                  // #region agent log
                  fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:302',message:'Opportunity already correct',data:{messageId:msg.id,currentSignal:msg.signal,tagType},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
                  // #endregion
                }
              }
              // Fix red flags - should have signal: "red-flag"
              else if (tagType === 'red-flag') {
                if (msg.signal !== 'red-flag') {
                  newSignal = 'red-flag';
                  shouldUpdate = true;
                  // #region agent log
                  fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:308',message:'Red flag needs fix',data:{messageId:msg.id,currentSignal:msg.signal,newSignal:'red-flag',tagType},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
                  // #endregion
                } else {
                  // #region agent log
                  fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:313',message:'Red flag already correct',data:{messageId:msg.id,currentSignal:msg.signal,tagType},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
                  // #endregion
                }
              }
              
              if (shouldUpdate) {
                // #region agent log
                fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:320',message:'Fixing mismatch from cached',data:{messageId:msg.id,oldSignal:msg.signal,newSignal,tagType},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
                // #endregion
                
                // @ts-expect-error
                await prisma.message.update({
                  where: { id: msg.id },
                  data: { signal: newSignal as any },
                });
                fixedCount++;
              }
            } catch (e) {
              // Ignore parse errors
            }
          }
          
          // #region agent log
          fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:305',message:'Cleanup from cached response complete',data:{fixedCount,totalMessages:allMessagesWithMetadata.length,mismatches:mismatches.slice(0,10)},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
          // #endregion
        } catch (cleanupError) {
          // #region agent log
          fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:310',message:'Cleanup error from cached response',data:{error:cleanupError instanceof Error?cleanupError.message:String(cleanupError)},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
          // #endregion
          console.error('Error during signal cleanup (cached response):', cleanupError);
        }
      })();
      
      // Also check and fix messages with signals/metadata but empty insights (even for cached responses)
      (async () => {
        try {
          // Get all messages - those with signals and those that might have metadata but need insights
          // @ts-expect-error - PrismaClient with adapter may not expose types correctly, but runtime works
          const allMessages = await prisma.message.findMany({
            where: {
              targetPersonaId,
            },
            select: {
              id: true,
              text: true,
              sender: true,
              signal: true,
              metadata: true,
            },
          });

          // Get persona for context
          // @ts-expect-error - PrismaClient with adapter may not expose types correctly, but runtime works
          const personaForContext = await prisma.targetPersona.findFirst({
            where: { id: targetPersonaId },
            select: { name: true, goal: true },
          });

          // Find messages needing insights (signals without metadata, or metadata without insights)
          const messagesNeedingInsights = allMessages.filter((msg: any) => {
            // If has signal but no metadata
            if (msg.signal && !msg.metadata) return true;
            
            // If has metadata, check if it has insight
            if (msg.metadata) {
              try {
                const parsed = typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata;
                const hasInsight = parsed.reason || parsed.suggestion || parsed.insight;
                // If signal exists but no insight, or if metadata exists but no insight
                return !hasInsight;
              } catch {
                return true; // Can't parse, treat as needing insight
              }
            }
            
            return false;
          });

          if (messagesNeedingInsights.length === 0) return;

          // Generate insights for messages needing them (limit to 10 per run)
          for (const msg of messagesNeedingInsights.slice(0, 10)) {
            try {
              // Get context from latest snapshot if available
              // @ts-expect-error
              const latestSnapshot = await prisma.analysisHistory.findFirst({
                where: { targetPersonaId },
                orderBy: { timestamp: 'desc' },
                select: { personalitySnapshot: true, relationshipArc: true },
              });
              
              const snapshotContext = latestSnapshot?.personalitySnapshot
                ? `PERSONALITY SNAPSHOT (What you already know about ${personaForContext?.name || 'the person'}):\n${JSON.stringify(latestSnapshot.personalitySnapshot, null, 2)}\n\nAnalyze this single message in context.`
                : `Analyze this single message from ${personaForContext?.name || 'the person'}.`;
              
              const relationshipArc = latestSnapshot?.relationshipArc || null;
              
              const singleMessageAnalysis = await analyzeMessages(
                [{ text: msg.text, sender: msg.sender }],
                personaForContext?.goal || undefined,
                snapshotContext,
                personaForContext?.name,
                relationshipArc
              );

              let generatedInsight: string | undefined;
              let metadataToStore: any = {};

              if (msg.signal === 'red-flag') {
                const redFlag = singleMessageAnalysis.redFlags?.[0] as any;
                generatedInsight = redFlag?.reason || redFlag?.insight || redFlag?.description;
                if (generatedInsight) {
                  metadataToStore = { reason: generatedInsight, tagType: 'red-flag' };
                }
              } else if (msg.signal === 'missed-dive') {
                const opp = singleMessageAnalysis.missedOpportunities?.[0] as any;
                generatedInsight = opp?.suggestion || opp?.insight;
                if (generatedInsight) {
                  metadataToStore = {
                    topic: opp?.topic,
                    suggestion: generatedInsight,
                    tagType: 'opportunity',
                  };
                }
              } else {
                // Check for green flags or coaching notes
                const greenFlag = singleMessageAnalysis.greenFlags?.[0] as any;
                const coachingNote = singleMessageAnalysis.coachingNotes?.[0] as any;
                
                if (greenFlag && (greenFlag.reason || greenFlag.insight)) {
                  generatedInsight = greenFlag.reason || greenFlag.insight || greenFlag.description;
                  if (generatedInsight) {
                    metadataToStore = { reason: generatedInsight, tagType: 'green-flag' };
                  }
                } else if (coachingNote && coachingNote.insight) {
                  generatedInsight = coachingNote.insight;
                  if (generatedInsight) {
                    metadataToStore = {
                      insight: generatedInsight,
                      audioScript: coachingNote.audioScript,
                      tagType: 'coaching-note',
                    };
                  }
                }
              }

              if (generatedInsight && Object.keys(metadataToStore).length > 0) {
                // Determine if we need to clear the signal field
                // Green flags and coaching notes should have signal: null
                const shouldClearSignal = metadataToStore.tagType === 'green-flag' || metadataToStore.tagType === 'coaching-note';
                
                // @ts-expect-error
                await prisma.message.updateMany({
                  where: {
                    id: msg.id,
                    targetPersonaId,
                  },
                  data: {
                    metadata: JSON.stringify(metadataToStore),
                    // Only update signal if it's red-flag or missed-dive (and not being cleared)
                    ...(shouldClearSignal 
                      ? { signal: null } 
                      : (msg.signal === 'red-flag' || msg.signal === 'missed-dive' 
                        ? { signal: msg.signal } 
                        : {})),
                  },
                });
                console.log(`Generated and stored insight for message ${msg.id} (${metadataToStore.tagType || msg.signal})`);
              }
            } catch (error) {
              console.error(`Error generating insight for message ${msg.id}:`, error);
            }
          }
        } catch (error) {
          console.error('Error checking messages with empty metadata:', error);
        }
      })();
      
      // REMOVED: Individual audio generation for cached responses - replaced with comprehensive audio
      
      // Extract engine data from latest analysisHistory (even for cached responses)
      // This ensures progressive analysis results are always included
      const cachedEnrichedAnalysis = {
        rapportScore: cachedRapportScore,
        recentSignal: latestSnapshot.currentVibe || 'Building connection...',
        nextLikelyMove: 'They will likely respond positively',
      };
      const engineData = await extractEngineDataFromHistory(targetPersonaId, cachedEnrichedAnalysis);
      
      // Merge engine data into actionPlan
      const mergedActionPlan = {
        ...(latestSnapshot.actionPlan || {}),
        ...(engineData.tacticalMove ? { tacticalMove: engineData.tacticalMove } : {}),
        ...(engineData.goalProgress ? { goalProgress: engineData.goalProgress } : {}),
        ...(engineData.nextSteps ? { nextSteps: engineData.nextSteps } : {}),
        ...(engineData.obstacles ? { obstacles: engineData.obstacles } : {}),
        ...(engineData.nextMoveDetails ? { nextMoveDetails: engineData.nextMoveDetails } : {}),
        ...(engineData.strategicOptions ? { strategicOptions: engineData.strategicOptions } : {}),
        ...(engineData.riskAssessment ? { riskAssessment: engineData.riskAssessment } : {}),
      };
      
      return NextResponse.json({
        rapportScore: cachedRapportScore,
        recentSignal: latestSnapshot.currentVibe || 'Building connection...',
        redFlags: cachedTaggedMessages.filter((t: any) => t.tagType === 'red-flag'),
        greenFlags: cachedTaggedMessages.filter((t: any) => t.tagType === 'green-flag'),
        missedOpportunities: cachedTaggedMessages.filter((t: any) => t.tagType === 'opportunity'),
        coachingNotes: cachedTaggedMessages.filter((t: any) => t.tagType === 'coaching-note'),
        taggedMessages: cachedTaggedMessages,
        personalitySnapshot: latestSnapshot.personalitySnapshot,
        relationshipArc: latestSnapshot.relationshipArc,
        actionPlan: mergedActionPlan,
        dailyBriefingUrl: latestSnapshot.dailyBriefingUrl,
        // Include other engine data fields (not actionPlan related)
        nextLikelyMove: engineData.nextLikelyMove || 'They will likely respond positively',
        keyLearnings: engineData.keyLearnings || [],
        timeInsights: engineData.timeInsights || null,
        communicationPreferences: engineData.communicationPreferences || null,
        emotionalProfile: engineData.emotionalProfile || null,
        vibe: engineData.vibe || null,
        vibeTrend: engineData.vibeTrend || null,
        vibeInsights: engineData.vibeInsights || [],
        vibeRecommendation: engineData.vibeRecommendation || null,
      });
    }

    // Build context for AI with previous snapshot and relationship arc
    const snapshotContext = latestSnapshot
      ? `PERSONALITY SNAPSHOT (What you already know about ${persona.name}):\n${JSON.stringify(latestSnapshot.personalitySnapshot, null, 2)}\n\nNow, update this understanding based on these new messages.`
      : `This is your first analysis of ${persona.name}. Build a comprehensive personality snapshot.`;

    const relationshipArc = latestSnapshot?.relationshipArc || (previousSnapshot.length > 1 ? previousSnapshot[1].relationshipArc : null);

    // Analyze with Gemini (with goal context, snapshot, and relationship arc)
    const analysis = await analyzeMessages(
      reversedMessages.map((m: any) => ({ text: m.text, sender: m.sender })),
      persona?.goal || undefined,
      snapshotContext,
      persona.name,
      relationshipArc
    );

    // Map analysis back to message IDs (by index)
    const messageMap = new Map(
      reversedMessages.map((m: any, idx: number) => [idx.toString(), m.id])
    );

    // Update messages with signals and metadata (red flags, missed opportunities, green flags, coaching notes)
    const signalsToUpdate: Array<{ id: string; signal: string; metadata?: string }> = [];
    const metadataToUpdate: Array<{ id: string; metadata: string }> = []; // For green flags and coaching notes (no signal field)
    
    // Helper function to check if an insight is generic/meaningless
    const isGenericInsight = (text: string): boolean => {
      if (!text || text.trim().length === 0) return true;
      const lower = text.toLowerCase().trim();
      const genericPatterns = [
        'this message needs attention',
        'there may be a concern to address',
        'you could explore',
        'to move forward',
        'this was a chance to deepen',
        'this message shows positive',
        'connection and rapport',
        'connection opportunity',
        'this was a chance',
        'deepen the connection',
        'may be a concern',
      ];
      // Check if text contains generic patterns AND is short (likely a template)
      // Also check if it's exactly one of the known generic messages
      const isGenericTemplate = genericPatterns.some(pattern => lower.includes(pattern)) && text.length < 120;
      const isExactGeneric = lower === 'this message needs attention - there may be a concern to address.' ||
                             lower === 'you could explore connection opportunity to move forward.' ||
                             lower === 'this message shows positive connection and rapport.' ||
                             lower === 'this was a chance to deepen the connection.';
      return isGenericTemplate || isExactGeneric;
    };

    // Map red flags to messages - ONLY store if we have a meaningful reason
    (analysis.redFlags || []).forEach((flag: any) => {
      const messageId = messageMap.get(flag.messageId?.toString() || '') as string | undefined;
      if (messageId) {
        const reason = flag.reason || flag.insight || flag.description || '';
        // Only store if we have a meaningful, non-generic reason
        if (reason && reason.trim().length > 0 && !isGenericInsight(reason)) {
          signalsToUpdate.push({
            id: messageId,
            signal: 'red-flag',
            metadata: JSON.stringify({ reason: reason.trim(), tagType: 'red-flag' }),
          });
        }
      }
    });

    // Map missed opportunities to messages - ONLY store if we have a meaningful suggestion
    (analysis.missedOpportunities || []).forEach((opp: any) => {
      const messageId = messageMap.get(opp.messageId?.toString() || '') as string | undefined;
      if (messageId) {
        const suggestion = opp.suggestion || opp.insight || '';
        const topic = opp.topic || '';
        // Only store if we have a meaningful, non-generic suggestion
        if (suggestion && suggestion.trim().length > 0 && !isGenericInsight(suggestion)) {
          signalsToUpdate.push({
            id: messageId,
            signal: 'missed-dive',
            metadata: JSON.stringify({ topic: topic, suggestion: suggestion.trim(), tagType: 'opportunity' }),
          });
        }
      }
    });

    // Map green flags to messages (store in metadata, no signal field) - ONLY store if meaningful
    (analysis.greenFlags || []).forEach((flag: any) => {
      const messageId = messageMap.get(flag.messageId?.toString() || '') as string | undefined;
      if (messageId) {
        const reason = flag.reason || flag.insight || flag.description || '';
        // Only store if we have a meaningful, non-generic reason
        if (reason && reason.trim().length > 0 && !isGenericInsight(reason)) {
          metadataToUpdate.push({
            id: messageId,
            metadata: JSON.stringify({ reason: reason.trim(), tagType: 'green-flag' }),
          });
        }
      }
    });

    // Map coaching notes to messages (store in metadata)
    // Skip messages that already have signals - coaching notes should only be on messages without signals
    (analysis.coachingNotes || []).forEach((note: any) => {
      const messageId = messageMap.get(note.messageId?.toString() || '') as string | undefined;
      if (messageId && note.insight) {
        // Check if message already has a signal - coaching notes should only be on messages without signals
        const existingMessage = reversedMessages.find((m: any) => m.id === messageId);
        if (existingMessage && existingMessage.signal) {
          // Skip adding coaching note to messages that already have signals
          // Coaching notes are for user messages without signals
          return;
        }
        
        metadataToUpdate.push({
          id: messageId,
          metadata: JSON.stringify({ 
            insight: note.insight, 
            audioScript: note.audioScript,
            tagType: 'coaching-note' 
          }),
        });
      }
    });

    // Update messages in database (only if there are signals to update)
    // Use updateMany to avoid errors if message doesn't exist
    if (signalsToUpdate.length > 0) {
      // Group by signal type for batch updates
      const redFlagIds = signalsToUpdate.filter(s => s.signal === 'red-flag').map(s => s.id);
      const missedDiveIds = signalsToUpdate.filter(s => s.signal === 'missed-dive').map(s => s.id);
      
      // Update red flags with metadata
      if (redFlagIds.length > 0) {
        await Promise.all(
          redFlagIds.map((id) => {
            const sig = signalsToUpdate.find(s => s.id === id && s.signal === 'red-flag');
            if (sig) {
              // @ts-expect-error
              return prisma.message.updateMany({
                where: {
                  id,
                  targetPersonaId,
                },
                data: {
                  signal: 'red-flag' as any,
                  metadata: sig.metadata,
                },
              }).catch((err: any) => {
                console.error(`Error updating red flag for message ${id}:`, err);
              });
            }
          })
        );
      }
      
      // Update missed opportunities
      if (missedDiveIds.length > 0) {
        await Promise.all(
          missedDiveIds.map((id) => {
            const sig = signalsToUpdate.find(s => s.id === id && s.signal === 'missed-dive');
            if (sig) {
              // @ts-expect-error
              return prisma.message.updateMany({
                where: {
                  id,
                  targetPersonaId,
                },
                data: {
                  signal: 'missed-dive' as any,
                  metadata: sig.metadata,
                },
              }).catch((err: any) => {
                console.error(`Error updating missed dive for message ${id}:`, err);
              });
            }
          })
        );
      }
    }

    // Update metadata for green flags and coaching notes (no signal field - must clear signal if it exists)
    if (metadataToUpdate.length > 0) {
      await Promise.all(
        metadataToUpdate.map((item: any) => {
          // Parse metadata to check tagType
          let tagType = 'unknown';
          try {
            const parsed = JSON.parse(item.metadata);
            tagType = parsed.tagType || 'unknown';
          } catch (e) {
            // Ignore parse errors
          }
          
          // Green flags and coaching notes should have signal: null
          const shouldClearSignal = tagType === 'green-flag' || tagType === 'coaching-note';
          
          // @ts-expect-error
          return prisma.message.updateMany({
            where: {
              id: item.id,
              targetPersonaId,
            },
            data: {
              metadata: item.metadata,
              // Clear signal field for green flags and coaching notes
              ...(shouldClearSignal ? { signal: null } : {}),
            },
          }).catch((err: any) => {
            console.error(`Error updating metadata for message ${item.id}:`, err);
          });
        })
      );
      
      // After updating metadata, fix any signal/tagType mismatches for all messages with metadata
      // This ensures consistency even if there were previous inconsistencies
      try {
        // #region agent log
        fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:577',message:'Starting signal cleanup',data:{targetPersonaId},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
        // #endregion
        
        // @ts-expect-error
        const allMessagesWithMetadata = await prisma.message.findMany({
          where: {
            targetPersonaId,
            metadata: { not: null },
          },
          select: { id: true, signal: true, metadata: true },
        });
        
        // #region agent log
        fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:585',message:'Found messages with metadata',data:{totalMessages:allMessagesWithMetadata.length},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
        // #endregion
        
        let fixedCount = 0;
        let errorCount = 0;
        const mismatches: Array<{id: string; signal: string | null; tagType: string}> = [];
        
        for (const msg of allMessagesWithMetadata) {
          if (!msg.metadata) continue;
          try {
            const metadata = JSON.parse(msg.metadata);
            const tagType = metadata.tagType;
            
            if (!tagType) continue;
            
            // Log all messages for debugging
            mismatches.push({ id: msg.id, signal: msg.signal, tagType });
            
            let shouldUpdate = false;
            let newSignal: string | null = null;
            
            // Fix green flags and coaching notes - should have signal: null
            // Check for both null and empty string (PostgreSQL can store empty strings)
            if (tagType === 'green-flag' || tagType === 'coaching-note') {
              if (msg.signal !== null && msg.signal !== '') {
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
              // #region agent log
              fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:620',message:'Fixing signal mismatch',data:{messageId:msg.id,oldSignal:msg.signal,newSignal,tagType},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
              // #endregion
              
              // @ts-expect-error
              await prisma.message.update({
                where: { id: msg.id },
                data: { signal: newSignal as any },
              });
              fixedCount++;
            }
          } catch (e) {
            errorCount++;
            // Ignore parse errors for individual messages
          }
        }
        
        // #region agent log
        fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:635',message:'Signal cleanup complete',data:{fixedCount,errorCount,totalMessages:allMessagesWithMetadata.length,mismatches:mismatches.slice(0,5)},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
        // #endregion
      } catch (cleanupError) {
        // Log but don't fail the analysis if cleanup fails
        // #region agent log
        fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:640',message:'Signal cleanup error',data:{error:cleanupError instanceof Error?cleanupError.message:String(cleanupError)},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'G'})}).catch(()=>{});
        // #endregion
        console.error('Error during signal cleanup:', cleanupError);
      }
    }

    // Generate hash of the analysis text for caching
    const analysisText = `${analysis.recentSignal || ''} ${analysis.voiceScript || ''} ${analysis.nextLikelyMove || ''}`.trim();
    const analysisTextHash = hashText(analysisText);

    const enrichedAnalysis = {
      rapportScore: analysis.rapportScore || 0,
      energyLevel: analysis.energyLevel || 50,
      warmthLevel: analysis.warmthLevel || 50,
      successRate: analysis.successRate || 50,
      growthRate: analysis.growthRate || 50,
      recentSignal: analysis.recentSignal || analysis.nextMove || 'No signals detected',
      voiceScript: analysis.voiceScript || analysis.nextMove || 'Continue the conversation naturally',
      nextLikelyMove: analysis.nextLikelyMove || 'They will likely respond positively',
      actionPlan: analysis.actionPlan || {
        tacticalMove: 'Continue the conversation naturally',
        energyAdjustment: 'Maintain current energy level',
        goalProgress: 'Building connection steadily',
      },
      relationshipArc: analysis.relationshipArc || {
        currentState: 'Building connection',
        trend: 'stable',
        emotionalState: 'Neutral',
      },
      analysisTextHash,
      lastMessageId,
      redFlags: analysis.redFlags?.map((flag: any) => {
        const mappedId = messageMap.get(flag.messageId?.toString() || '') || flag.messageId?.toString() || '';
        return Object.assign({}, flag, { messageId: mappedId as string });
      }) || [],
      greenFlags: analysis.greenFlags?.map((flag: any) => {
        const mappedId = messageMap.get(flag.messageId?.toString() || '') || flag.messageId?.toString() || '';
        return Object.assign({}, flag, { messageId: mappedId as string });
      }) || [],
      missedOpportunities: analysis.missedOpportunities?.map((opp: any) => {
        const mappedId = messageMap.get(opp.messageId?.toString() || '') || opp.messageId?.toString() || '';
        return Object.assign({}, opp, { messageId: mappedId as string });
      }) || [],
      coachingNotes: analysis.coachingNotes?.map((note: any) => {
        const mappedId = messageMap.get(note.messageId?.toString() || '') || note.messageId?.toString() || '';
        return {
          ...note,
          messageId: mappedId as string,
        };
      }) || [],
      // Tagged messages array for easier consumption - ensure we use actual message IDs and real insights
      taggedMessages: (() => {
        // #region agent log
        fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:305',message:'Building taggedMessages',data:{redFlagsCount:analysis.redFlags?.length||0,greenFlagsCount:analysis.greenFlags?.length||0,opportunitiesCount:analysis.missedOpportunities?.length||0,coachingNotesCount:analysis.coachingNotes?.length||0},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'C'})}).catch(()=>{});
        // #endregion
        
        // Build set of message IDs already in analysis to avoid duplicates
        const analyzedMessageIds = new Set<string>();
        
        // First, add all messages from analysis
        const analysisTagged = [
        ...(analysis.redFlags || []).map((flag: any) => {
          const messageIndex = flag.messageId?.toString() || '';
          const actualMessageId = messageMap.get(messageIndex) as string | undefined;
          if (!actualMessageId) return null;
          
          analyzedMessageIds.add(actualMessageId);
          
          // Get the actual reason/insight from the flag - only return if meaningful
          const rawInsight = flag.reason || flag.insight || flag.description || '';
          const insight = rawInsight.trim();
          
          // Only return if we have a meaningful, non-generic insight
          if (!insight || isGenericInsight(insight)) return null;
          
          return {
            messageId: actualMessageId,
            tagType: 'red-flag' as const,
            insight: insight,
          };
        }).filter(Boolean),
        ...(analysis.greenFlags || []).map((flag: any) => {
          const messageIndex = flag.messageId?.toString() || '';
          const actualMessageId = messageMap.get(messageIndex) as string | undefined;
          if (!actualMessageId) return null;
          
          analyzedMessageIds.add(actualMessageId);
          
          // Get the actual reason/insight from the flag - only return if meaningful
          const rawInsight = flag.reason || flag.insight || flag.description || '';
          const insight = rawInsight.trim();
          
          // Only return if we have a meaningful, non-generic insight
          if (!insight || isGenericInsight(insight)) return null;
          
          return {
            messageId: actualMessageId,
            tagType: 'green-flag' as const,
            insight: insight,
          };
        }).filter(Boolean),
        ...(analysis.missedOpportunities || []).map((opp: any) => {
          const messageIndex = opp.messageId?.toString() || '';
          const actualMessageId = messageMap.get(messageIndex) as string | undefined;
          if (!actualMessageId) return null;
          
          analyzedMessageIds.add(actualMessageId);
          
          // Build insight from suggestion and topic - only return if meaningful
          const rawSuggestion = opp.suggestion || opp.insight || '';
          const insight = rawSuggestion.trim();
          
          // Only return if we have a meaningful, non-generic insight
          if (!insight || isGenericInsight(insight)) return null;
          
          return {
            messageId: actualMessageId,
            tagType: 'opportunity' as const,
            insight: insight,
          };
        }).filter(Boolean),
        ...(analysis.coachingNotes || []).map((note: any) => {
          const messageIndex = note.messageId?.toString() || '';
          const actualMessageId = messageMap.get(messageIndex) as string | undefined;
          if (!actualMessageId) return null;
          
          analyzedMessageIds.add(actualMessageId);
          
          const rawInsight = note.insight || note.audioScript || '';
          const insight = rawInsight.trim();
          if (!insight) return null;
          
          return {
            messageId: actualMessageId,
            tagType: 'coaching-note' as const,
            insight: insight,
            audioUrl: note.audioUrl,
          };
        }).filter(Boolean),
        ];
        
        // Now add messages from database that have signals but weren't in analysis
        const dbTagged = reversedMessages
          .filter((msg: any) => {
            // Only include if not already in analysis and has a signal
            return msg.signal && !analyzedMessageIds.has(msg.id);
          })
          .map((msg: any) => {
            let metadataInsight: string | undefined;
            let metadataTopic: string | undefined;
            
            if (msg.metadata) {
              try {
                const parsedMetadata = typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata;
                metadataInsight = parsedMetadata.suggestion || parsedMetadata.reason || parsedMetadata.insight;
                metadataTopic = parsedMetadata.topic;
              } catch (e) {
                // Ignore parse errors
              }
            }
            
            // Map signal to tagType
            let tagType: 'red-flag' | 'opportunity' | undefined;
            if (msg.signal === 'red-flag') {
              tagType = 'red-flag';
            } else if (msg.signal === 'missed-dive') {
              tagType = 'opportunity';
            }
            
            if (!tagType) return null;
            
            // Use metadata insight if available and meaningful, otherwise skip
            const insight = metadataInsight?.trim() || '';
            
            // Only return if we have a meaningful, non-generic insight
            if (!insight || isGenericInsight(insight)) return null;
            
            return {
              messageId: msg.id,
              tagType: tagType,
              insight: insight,
            };
          })
          .filter(Boolean);
        
        return [...analysisTagged, ...dbTagged];
      })(),
      nextMove: analysis.nextMove || 'Continue the conversation naturally',
      personalitySnapshot: analysis.personalitySnapshot || {},
    };
    
    // #region agent log
    fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'analyze/route.ts:372',message:'Analysis enriched complete',data:{rapportScore:enrichedAnalysis.rapportScore,actionPlanGoalProgress:enrichedAnalysis.actionPlan?.goalProgress,actionPlanType:typeof enrichedAnalysis.actionPlan?.goalProgress,messageCount:messages.length,messageLimit,taggedMessagesCount:enrichedAnalysis.taggedMessages?.length||0},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'B'})}).catch(()=>{});
    // #endregion

    // Run progressive analysis in background with automatic continuation and retry
    // This ensures all messages eventually get analyzed, even for large chats
    // Check if there's an in-progress analysis and continue it
    (async () => {
      try {
        // Early lock check: Check in-memory lock first
        const lockStatus = getAnalysisLockStatus(targetPersonaId);
        if (lockStatus.isLocked) {
          console.log(`🔒 Analysis already running (in-memory lock, age: ${Math.round((lockStatus.lockAge || 0) / 1000)}s), skipping background trigger`);
          return; // Don't trigger another analysis
        }

        // Check for ANY recent analysis (including complete)
        // @ts-expect-error
        const latestAnalysis = await prisma.analysisHistory.findFirst({
          where: { targetPersonaId },
          orderBy: { timestamp: 'desc' },
        });

        // Check if analysis is already complete and messages haven't changed
        if (latestAnalysis?.analysisStatus === 'complete') {
          // Check if messages have changed
          // @ts-expect-error
          const lastMessage = await prisma.message.findFirst({
            where: { targetPersonaId },
            orderBy: { createdAt: 'desc' },
            select: { id: true },
          });
          
          // Check if all engines are complete
          const enginesCompleted = latestAnalysis.enginesCompleted 
            ? (typeof latestAnalysis.enginesCompleted === 'object' 
                ? latestAnalysis.enginesCompleted as Record<string, boolean>
                : {})
            : {};
          
          const allEnginesComplete = [
            'persona', 'redFlag', 'coachingNotes', 'greenFlag', 'opportunity',
            'timeInsights', 'learning', 'vibe', 'goalProgress', 'nextMove', 'stats', 'audioBriefing'
          ].every(engine => enginesCompleted[engine] === true);
          
          // Only re-run if:
          // 1. Messages have changed since last analysis, OR
          // 2. Not all engines are complete (some step was missed)
          const messagesChanged = latestAnalysis.lastAnalyzedMessageId && lastMessage?.id 
            ? lastMessage.id !== latestAnalysis.lastAnalyzedMessageId
            : false;
          
          if (allEnginesComplete && !messagesChanged) {
            console.log('✅ Analysis already complete, all engines done, no new messages - skipping');
            return; // Don't trigger new analysis
          }
          
          if (messagesChanged) {
            console.log('📊 New messages detected, re-running analysis...');
          } else if (!allEnginesComplete) {
            console.log('📊 Some engines incomplete, continuing from missed steps...');
          }
        } else {
          // If analysis status is not 'complete', check if all engines are actually complete
          // This handles cases where status might be 'in-progress' but all engines finished
          const enginesCompleted = latestAnalysis?.enginesCompleted 
            ? (typeof latestAnalysis.enginesCompleted === 'object' 
                ? latestAnalysis.enginesCompleted as Record<string, boolean>
                : {})
            : {};
          
          const allEngines = ['persona', 'redFlag', 'coachingNotes', 'greenFlag', 'opportunity',
            'timeInsights', 'learning', 'vibe', 'goalProgress', 'nextMove', 'stats', 'audioBriefing'];
          const allEnginesComplete = allEngines.every(engine => enginesCompleted[engine] === true);
          
          if (allEnginesComplete) {
            console.log('✅ All engines complete, no need to re-run analysis');
            return; // Don't trigger new analysis
          }
        }

        // Check for in-progress analysis or partial completion
        const inProgressAnalysis = latestAnalysis?.analysisStatus === 'in-progress' || 
          latestAnalysis?.analysisStatus === 'partial' ? latestAnalysis : null;

        // Only run if:
        // 1. There's an in-progress analysis that needs continuation, OR
        // 2. Analysis is complete but some engines are missing (continue from missed steps)
        const enginesCompleted = latestAnalysis?.enginesCompleted 
          ? (typeof latestAnalysis.enginesCompleted === 'object' 
              ? latestAnalysis.enginesCompleted as Record<string, boolean>
              : {})
          : {};
        
        const allEngines = ['persona', 'redFlag', 'coachingNotes', 'greenFlag', 'opportunity', 'timeInsights', 'learning', 'vibe', 'goalProgress', 'nextMove', 'stats', 'audioBriefing'];
        const hasIncompleteEngines = allEngines.some(engine => enginesCompleted[engine] !== true);
        
        const shouldRun = (inProgressAnalysis && 
          (!inProgressAnalysis.lastAnalysisRun || 
           (Date.now() - new Date(inProgressAnalysis.lastAnalysisRun).getTime() > 30000))) ||
          (latestAnalysis?.analysisStatus === 'complete' && hasIncompleteEngines);

        if (shouldRun) {
          // Get identity mapping from persona
          // @ts-expect-error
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
            personaGoal: persona?.goal || undefined,
            snapshotContext,
            relationshipArc,
            userAlias,
            targetAlias,
          });
        } else if (!latestAnalysis) {
          // No analysis exists at all - start fresh
          console.log('📊 No analysis found, starting fresh analysis...');
          
          // Get identity mapping from persona
          // @ts-expect-error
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
            personaGoal: persona?.goal || undefined,
            snapshotContext,
            relationshipArc,
            userAlias,
            targetAlias,
          });
        }
      } catch (error) {
        console.error('Error in progressive analysis:', error);
      }
    })();

    // REMOVED: Individual insight audio generation - replaced with comprehensive audio below
    // Individual audio files are too expensive and not user-friendly

    // Audio generation is now handled separately after analysis completes
    // Check for existing audio URL from previous complete analysis
    let dailyBriefingUrl: string | null = null;
    
    // @ts-expect-error
    const latestCompleteAnalysis = await prisma.analysisHistory.findFirst({
      where: {
        targetPersonaId,
        analysisStatus: 'complete',
        dailyBriefingUrl: { not: null },
      },
      orderBy: { timestamp: 'desc' },
    });
    
    if (latestCompleteAnalysis?.dailyBriefingUrl) {
      dailyBriefingUrl = latestCompleteAnalysis.dailyBriefingUrl;
    }
    
    // Note: Audio generation will be triggered by the background job
    // when analysis status becomes 'complete' (see /api/analyze/generate-audio)

    // Persist analysis to database
    // Persist the new analysis snapshot (if available)
    // @ts-expect-error - PrismaClient with adapter may not expose types correctly, but runtime works
    if (prisma.analysisHistory) {
      try {
        // Verify persona exists before creating analysis history
        // @ts-expect-error
        const personaExists = await prisma.targetPersona.findUnique({
          where: { id: targetPersonaId },
          select: { id: true },
        });
        
        if (personaExists) {
          // Store taggedMessages in personalitySnapshot for persistence
          const snapshotWithTags = {
            ...enrichedAnalysis.personalitySnapshot,
            rapportScore: enrichedAnalysis.rapportScore,
            taggedMessages: enrichedAnalysis.taggedMessages || [],
          };
          
          // Get total message count for status tracking
          // @ts-expect-error
          const totalMessages = await prisma.message.count({
            where: { targetPersonaId },
          });

          // @ts-expect-error
          await prisma.analysisHistory.create({
            data: {
              targetPersonaId,
              personalitySnapshot: snapshotWithTags,
              relationshipArc: enrichedAnalysis.relationshipArc,
              currentVibe: enrichedAnalysis.recentSignal,
              dailyBriefingUrl,
              analysisTextHash: enrichedAnalysis.analysisTextHash,
              lastAnalyzedMessageId: enrichedAnalysis.lastMessageId,
              actionPlan: enrichedAnalysis.actionPlan,
              // Progressive analysis tracking
              analysisStatus: 'in-progress', // Will be updated by progressive analysis
              messagesAnalyzed: messages.length, // Initial count from main analysis
              totalMessages,
              lastAnalysisRun: new Date(),
            },
          });
        } else {
          console.warn(`Persona ${targetPersonaId} not found, skipping analysis history save`);
        }
      } catch (error: any) {
        console.error('Error saving analysis history:', error);
        // Continue without saving - analysis still works
      }
    } else {
      console.warn('analysisHistory is not available. Please restart the dev server after running: pnpm prisma generate');
    }

    // Extract engine data from latest analysisHistory (always fetch latest after any analysis)
    const engineData = await extractEngineDataFromHistory(targetPersonaId, enrichedAnalysis);

    // Merge engine data into actionPlan
    const mergedActionPlan = {
      ...(enrichedAnalysis.actionPlan || {}),
      ...(engineData.tacticalMove ? { tacticalMove: engineData.tacticalMove } : {}),
      ...(engineData.goalProgress ? { goalProgress: engineData.goalProgress } : {}),
      ...(engineData.nextSteps ? { nextSteps: engineData.nextSteps } : {}),
      ...(engineData.obstacles ? { obstacles: engineData.obstacles } : {}),
      ...(engineData.nextMoveDetails ? { nextMoveDetails: engineData.nextMoveDetails } : {}),
      ...(engineData.strategicOptions ? { strategicOptions: engineData.strategicOptions } : {}),
      ...(engineData.riskAssessment ? { riskAssessment: engineData.riskAssessment } : {}),
    };

    // Re-check allEnginesComplete from latest snapshot (may have changed during analysis)
    let finalAllEnginesComplete = allEnginesComplete;
    try {
      // @ts-expect-error
      if (prisma.analysisHistory) {
        // @ts-expect-error
        const latestCheck = await prisma.analysisHistory.findFirst({
          where: { targetPersonaId },
          orderBy: { timestamp: 'desc' },
          select: { enginesCompleted: true, analysisStatus: true },
        });
        if (latestCheck?.enginesCompleted) {
          const enginesCompleted = typeof latestCheck.enginesCompleted === 'object' && latestCheck.enginesCompleted !== null
            ? latestCheck.enginesCompleted as Record<string, boolean>
            : {};
          const allEngines = ['persona', 'redFlag', 'coachingNotes', 'greenFlag', 'opportunity', 'timeInsights', 'learning', 'vibe', 'goalProgress', 'nextMove', 'stats', 'audioBriefing'];
          finalAllEnginesComplete = allEngines.every(engine => enginesCompleted[engine] === true);
        }
        if (!finalAllEnginesComplete && latestCheck?.analysisStatus === 'complete') {
          finalAllEnginesComplete = true;
        }
      }
    } catch (e) {
      // Use existing value on error
    }

    // Add dailyBriefingUrl and new engine data to response
    const response = {
      ...enrichedAnalysis,
      actionPlan: mergedActionPlan,
      dailyBriefingUrl,
      allEnginesComplete: finalAllEnginesComplete, // Include completion status
      // Include other engine data fields (not actionPlan related)
      nextLikelyMove: engineData.nextLikelyMove || enrichedAnalysis.nextLikelyMove || 'They will likely respond positively',
      keyLearnings: engineData.keyLearnings || [],
      timeInsights: engineData.timeInsights || null,
      communicationPreferences: engineData.communicationPreferences || null,
      emotionalProfile: engineData.emotionalProfile || null,
      vibe: engineData.vibe || null,
      vibeTrend: engineData.vibeTrend || null,
      vibeInsights: engineData.vibeInsights || [],
      vibeRecommendation: engineData.vibeRecommendation || null,
    };

    return NextResponse.json(response);
  } catch (error: any) {
    console.error('Error analyzing messages:', error);
    return NextResponse.json(
      { error: 'Failed to analyze messages' },
      { status: 500 }
    );
  }
}

