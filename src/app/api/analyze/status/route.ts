import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';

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
    const targetPersonaId = searchParams.get('targetPersonaId');

    if (!targetPersonaId) {
      return NextResponse.json(
        { error: 'targetPersonaId is required' },
        { status: 400 }
      );
    }

    // Verify persona belongs to user
    // @ts-expect-error
    const persona = await prisma.targetPersona.findFirst({
      where: {
        id: targetPersonaId,
        userId: user.id,
      },
      select: {
        id: true,
      },
    });

    if (!persona) {
      return NextResponse.json({ error: 'Persona not found' }, { status: 404 });
    }

    // Get latest analysis history
    // @ts-expect-error
    const latestAnalysis = await prisma.analysisHistory.findFirst({
      where: { targetPersonaId },
      orderBy: { timestamp: 'desc' },
      select: {
        analysisStatus: true,
        messagesAnalyzed: true,
        totalMessages: true,
        lastAnalysisRun: true,
        lastAnalyzedMessageId: true,
        timestamp: true,
        personalitySnapshot: true,
        relationshipArc: true,
        enginesCompleted: true,
        engineCompletionTimes: true,
      },
    });

    // Count total messages
    // @ts-expect-error
    const totalMessages = await prisma.message.count({
      where: { targetPersonaId },
    });

    // Count messages that need analysis (signals without metadata, or metadata without insights)
    // @ts-expect-error
    const messagesNeedingAnalysis = await prisma.message.findMany({
      where: {
        targetPersonaId,
      },
      select: {
        id: true,
        signal: true,
        metadata: true,
      },
      take: 1000, // Limit to avoid performance issues
    });

    const needsAnalysis = messagesNeedingAnalysis.filter((msg: any) => {
      // Has signal but no metadata
      if (msg.signal && !msg.metadata) return true;
      
      // Has metadata, check if it has insight
      if (msg.metadata) {
        try {
          const parsed = typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata;
          const hasInsight = parsed.reason || parsed.suggestion || parsed.insight;
          return !hasInsight;
        } catch {
          return true; // Can't parse, treat as needing insight
        }
      }
      
      // No signal, no metadata - might need green flag or coaching note
      if (!msg.signal && !msg.metadata) return true;
      
      return false;
    });

    // Use messagesAnalyzed from AnalysisHistory as primary source (more accurate)
    // Fallback to calculation if not available
    let messagesAnalyzed: number;
    if (latestAnalysis?.messagesAnalyzed !== null && latestAnalysis?.messagesAnalyzed !== undefined) {
      messagesAnalyzed = latestAnalysis.messagesAnalyzed;
    } else {
      // Fallback: calculate from needsAnalysis
      messagesAnalyzed = totalMessages - needsAnalysis.length;
    }
    
    // Use totalMessages from AnalysisHistory if available, otherwise use count
    const totalMessagesForProgress = latestAnalysis?.totalMessages || totalMessages;
    
    const progress = totalMessagesForProgress > 0 
      ? Math.round((messagesAnalyzed / totalMessagesForProgress) * 100) 
      : 100;
    
    // Extract engine completion status first (needed for status determination)
    let enginesCompleted: Record<string, boolean> = {};
    
    if (latestAnalysis?.enginesCompleted) {
      // Handle different possible formats: object, JSON string, or null
      if (typeof latestAnalysis.enginesCompleted === 'string') {
        try {
          enginesCompleted = JSON.parse(latestAnalysis.enginesCompleted) as Record<string, boolean>;
        } catch (e) {
          enginesCompleted = {};
        }
      } else if (typeof latestAnalysis.enginesCompleted === 'object' && latestAnalysis.enginesCompleted !== null) {
        enginesCompleted = latestAnalysis.enginesCompleted as Record<string, boolean>;
      }
    }
    
    const allEngines = [
      'persona',
      'redFlag',
      'coachingNotes',
      'greenFlag',
      'opportunity',
      'timeInsights',
      'learning',
      'vibe',
      'goalProgress',
      'nextMove',
      'stats',
      'audioBriefing',
    ];
    
    // Check if all engines are complete based on enginesCompleted object
    let allEnginesComplete = allEngines.every(engine => enginesCompleted[engine] === true);
    
    // FALLBACK: If enginesCompleted is empty, try to infer completion from other indicators
    // This handles cases where enginesCompleted wasn't properly saved but analysis finished
    if (!allEnginesComplete && Object.keys(enginesCompleted).length === 0) {
      const currentStatus = latestAnalysis?.analysisStatus || 'complete';
      
      // If status is 'complete', assume all engines completed
      if (currentStatus === 'complete') {
        allEnginesComplete = true;
        // Populate enginesCompleted object for consistency
        allEngines.forEach(engine => {
          enginesCompleted[engine] = true;
        });
      } 
      // If status is 'in-progress' but we have analysis results (tagged messages), 
      // and it's been a while since last run, engines likely completed
      else if (currentStatus === 'in-progress' && latestAnalysis?.lastAnalysisRun) {
        const timeSinceLastRun = Date.now() - new Date(latestAnalysis.lastAnalysisRun).getTime();
        // If last run was more than 30 seconds ago and we have no messages needing analysis,
        // assume engines completed (they may have finished but status wasn't updated)
        if (timeSinceLastRun > 30000 && needsAnalysis.length === 0) {
          allEnginesComplete = true;
          // Populate enginesCompleted object for consistency
          allEngines.forEach(engine => {
            enginesCompleted[engine] = true;
          });
        }
      }
    }
    
    let status = latestAnalysis?.analysisStatus || 'complete';
    let isInProgress = status === 'in-progress' || status === 'partial';
    
    // If all engines are complete, force status to 'complete' even if it says 'in-progress'
    // This prevents re-triggering analysis when all engines are done
    if (allEnginesComplete && status !== 'complete') {
      status = 'complete';
      isInProgress = false;
      console.log('✅ All engines complete, forcing status to complete');
    }
    
    // Detect if analysis just completed (was in-progress/partial, now complete)
    const wasInProgress = latestAnalysis?.analysisStatus === 'in-progress' || latestAnalysis?.analysisStatus === 'partial';
    const justCompleted = wasInProgress && status === 'complete' && latestAnalysis?.lastAnalysisRun 
      ? (Date.now() - new Date(latestAnalysis.lastAnalysisRun).getTime()) < 10000 // Completed within last 10 seconds
      : false;

    // If analysis is stuck (in-progress but no recent activity), trigger continuation
    // But only if it's been more than 30 seconds AND less than 5 minutes (to avoid infinite loops)
    // AND only if not all engines are complete
    if (isInProgress && needsAnalysis.length > 0) {
      // Don't trigger continuation if all engines are complete
      if (allEnginesComplete) {
        // All engines are done, but status might still be 'in-progress' - don't trigger
        console.log('✅ All engines complete, skipping continuation trigger');
      } else {
        // Only trigger continuation if not all engines are complete
        const lastRun = latestAnalysis?.lastAnalysisRun || latestAnalysis?.timestamp;
        const timeSinceLastRun = lastRun 
          ? new Date().getTime() - new Date(lastRun).getTime() 
          : Infinity;
        
        // If it's been more than 30 seconds but less than 5 minutes since last run, trigger continuation
        // This prevents infinite loops while still allowing continuation
        if (timeSinceLastRun > 30000 && timeSinceLastRun < 300000) {
          // Trigger continuation in background (don't wait)
          (async () => {
            try {
              const { runProgressiveAnalysis } = await import('@/lib/progressive-analysis');
              // @ts-expect-error
              const persona = await prisma.targetPersona.findFirst({
                where: { id: targetPersonaId },
                select: {
                  id: true,
                  name: true,
                  goal: true,
                },
              });
              
              if (persona) {
                const snapshotContext = latestAnalysis?.personalitySnapshot
                  ? `Previous analysis: ${JSON.stringify(latestAnalysis.personalitySnapshot)}`
                  : undefined;
                
                await runProgressiveAnalysis({
                  targetPersonaId,
                  personaName: persona.name || 'Unknown',
                  personaGoal: persona.goal || undefined,
                  snapshotContext,
                  relationshipArc: latestAnalysis?.relationshipArc || undefined,
                  batchSize: 10,
                  maxRetries: 3,
                  retryDelay: 2000,
                });
              }
            } catch (error) {
              console.error('Error triggering analysis continuation from status endpoint:', error);
            }
          })();
        }
      }
    }

    // Engine completion status already extracted above
    const engineCompletionTimes = latestAnalysis?.engineCompletionTimes
      ? (typeof latestAnalysis.engineCompletionTimes === 'object'
          ? latestAnalysis.engineCompletionTimes as Record<string, string>
          : {})
      : {};

    // Determine current engine (first incomplete one, or null if all complete)
    let currentEngine: string | null = null;
    if (isInProgress && !allEnginesComplete) {
      const incompleteEngine = allEngines.find(engine => !enginesCompleted[engine]);
      currentEngine = incompleteEngine || null;
    }

    // Build engine status array
    const engineStatus = allEngines.map(engine => ({
      name: engine,
      label: engine === 'persona' ? 'Persona Analysis'
        : engine === 'redFlag' ? 'Red Flags'
        : engine === 'coachingNotes' ? 'Coaching Notes'
        : engine === 'greenFlag' ? 'Green Flags'
        : engine === 'opportunity' ? 'Opportunities'
        : engine === 'timeInsights' ? 'Time Insights'
        : engine === 'learning' ? 'Learning'
        : engine === 'vibe' ? 'Vibe Check'
        : engine === 'goalProgress' ? 'Goal Progress'
        : engine === 'nextMove' ? 'Next Move'
        : engine === 'stats' ? 'Stats & Action'
        : engine === 'audioBriefing' ? 'Audio Briefing'
        : engine,
      completed: enginesCompleted[engine] === true,
      inProgress: currentEngine === engine,
    }));

    // allEnginesComplete already calculated above

    return NextResponse.json({
      status,
      progress,
      messagesAnalyzed,
      totalMessages,
      messagesNeedingAnalysis: needsAnalysis.length,
      lastAnalysisRun: latestAnalysis?.lastAnalysisRun || latestAnalysis?.timestamp || null,
      isInProgress,
      lastAnalyzedMessageId: latestAnalysis?.lastAnalyzedMessageId || null,
      justCompleted, // Flag to help frontend know when to refresh
      enginesCompleted, // Engine completion status
      engineStatus, // Formatted engine status array
      currentEngine, // Current engine being processed
      allEnginesComplete, // Boolean indicating if all 12 engines are complete
    });
  } catch (error: any) {
    console.error('Error fetching analysis status:', error);
    return NextResponse.json(
      { error: 'Failed to fetch analysis status', details: error.message },
      { status: 500 }
    );
  }
}

