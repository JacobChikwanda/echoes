import { prisma } from "@/lib/prisma";
import {
  runPersonaEngine,
  runRedFlagEngine,
  runCoachingNotesEngine,
  runGreenFlagEngine,
  runOpportunityEngine,
  runTimeInsightsEngine,
  runLearningEngine,
  runVibeEngine,
  runGoalProgressEngine,
  runNextMoveEngine,
  runStatsAndActionEngine,
  runAudioBriefingEngine,
} from "@/lib/gemini-engines";

// Global lock to prevent concurrent analysis runs for the same persona
const LOCK_TIMEOUT = 5 * 60 * 1000; // 5 minute timeout

interface LockEntry {
  timestamp: number;
  promise: Promise<AnalysisResult>;
  resolve?: (result: AnalysisResult) => void;
}

const analysisLocks = new Map<string, LockEntry>(); // Store lock entries with promises

// Export for use in API routes to check lock status
export function getAnalysisLockStatus(targetPersonaId: string): { isLocked: boolean; lockAge?: number } {
  const lock = analysisLocks.get(targetPersonaId);
  if (!lock) return { isLocked: false };
  
  const lockAge = Date.now() - lock.timestamp;
  const isLocked = lockAge < LOCK_TIMEOUT;
  return { isLocked, lockAge };
}

interface ProgressiveAnalysisOptions {
  targetPersonaId: string;
  personaName: string;
  personaGoal?: string;
  snapshotContext?: string;
  relationshipArc?: any;
  userAlias?: string;
  targetAlias?: string;
}

interface AnalysisResult {
  success: boolean;
  processed: number;
  failed: string[];
  status: "complete" | "partial" | "in-progress";
}

/**
 * Sequential Micro-Engine Pipeline Orchestrator
 * Executes engines in strict order to prevent signal collisions
 */
export async function runProgressiveAnalysis(
  options: ProgressiveAnalysisOptions,
): Promise<AnalysisResult> {
  const {
    targetPersonaId,
    personaName,
    personaGoal,
    snapshotContext,
    relationshipArc,
    userAlias: providedUserAlias,
    targetAlias: providedTargetAlias,
  } = options;

  const now = Date.now();
  const lockKey = targetPersonaId;
  const existingLock = analysisLocks.get(lockKey);

  // Atomic check-and-set: If lock exists and is not stale, wait for existing analysis
  if (existingLock && (now - existingLock.timestamp < LOCK_TIMEOUT)) {
    console.log(`⚠️ Analysis already running for ${targetPersonaId} (lock age: ${Math.round((now - existingLock.timestamp) / 1000)}s), waiting for existing lock...`);
    return await existingLock.promise; // Wait for existing analysis to complete
  }

  if (existingLock && (now - existingLock.timestamp >= LOCK_TIMEOUT)) {
    console.log(`⚠️ Stale lock detected for ${targetPersonaId} (age: ${Math.round((now - existingLock.timestamp) / 1000)}s), allowing new analysis to proceed`);
    // Remove stale lock
    analysisLocks.delete(lockKey);
  }

  // Store resolveLock in outer scope so it can be accessed in finally block
  let resolveLock: ((result: AnalysisResult) => void) | undefined;
  
  // Create new lock with promise for atomic acquisition
  const lockPromise = new Promise<AnalysisResult>((resolve) => {
    resolveLock = resolve;
  });

  // Atomic lock acquisition
  analysisLocks.set(lockKey, {
    timestamp: now,
    promise: lockPromise,
    resolve: resolveLock,
  });
  console.log(`🔒 Lock acquired for ${targetPersonaId}`);

  try {
    // Get or create analysis history record
    // @ts-expect-error
    let analysisHistory = await prisma.analysisHistory.findFirst({
      where: { targetPersonaId },
      orderBy: { timestamp: "desc" },
    });

    // Get persona to extract identity mapping
    // @ts-expect-error
    const persona = await prisma.targetPersona.findFirst({
      where: { id: targetPersonaId },
      select: {
        userIdentityMapping: true,
        name: true,
      },
    });

    // Extract userAlias and targetAlias from identity mapping
    let userAlias = providedUserAlias || 'user';
    let targetAlias = providedTargetAlias || personaName;
    
    if (persona?.userIdentityMapping) {
      const mapping = typeof persona.userIdentityMapping === 'string' 
        ? JSON.parse(persona.userIdentityMapping) 
        : persona.userIdentityMapping;
      
      if (mapping.user_alias) userAlias = mapping.user_alias;
      if (mapping.target_alias) targetAlias = mapping.target_alias;
    }

    // Get the 30 most recent messages [MVD] for high-density context
    // @ts-expect-error
    const messages = await prisma.message.findMany({
      where: { targetPersonaId },
      orderBy: { createdAt: "desc" },
      take: 30, // [MVD] Limit to 30 most recent messages
      select: {
        id: true,
        text: true,
        sender: true,
        signal: true,
        metadata: true,
        createdAt: true,
      },
    });

    // Reverse to get chronological order
    const reversedMessages = messages.reverse();

    if (reversedMessages.length === 0) {
      return {
        success: true,
        processed: 0,
        failed: [],
        status: "complete",
      };
    }

    const processed: string[] = [];
    const failed: string[] = [];

    // Get total messages count for progress tracking
    // @ts-expect-error
    const totalMessages = await prisma.message.count({
      where: { targetPersonaId },
    });

    // Get the last message ID to check if new messages have been added
    const lastMessageId = reversedMessages.length > 0 ? reversedMessages[reversedMessages.length - 1].id : null;

    // Helper function to check if an engine should run
    const shouldRunEngine = (engineName: string): boolean => {
      if (!analysisHistory) return true; // No history, run all engines
      
      const enginesCompleted = typeof analysisHistory.enginesCompleted === 'object' && analysisHistory.enginesCompleted !== null
        ? analysisHistory.enginesCompleted as Record<string, boolean>
        : {};
      
      const engineCompleted = enginesCompleted[engineName] === true;
      
      // If engine hasn't completed, run it
      // Don't check lastAnalyzedMessageId here - that check should only happen at the start of analysis
      // This prevents engines from re-running after being marked complete
      return !engineCompleted;
    };

    // Helper function to mark an engine as complete
    const markEngineComplete = async (engineName: string) => {
      if (!analysisHistory) return;
      
      const enginesCompleted = typeof analysisHistory.enginesCompleted === 'object' && analysisHistory.enginesCompleted !== null
        ? { ...(analysisHistory.enginesCompleted as Record<string, boolean>) }
        : {};
      
      const engineCompletionTimes = typeof analysisHistory.engineCompletionTimes === 'object' && analysisHistory.engineCompletionTimes !== null
        ? { ...(analysisHistory.engineCompletionTimes as Record<string, string>) }
        : {};
      
      enginesCompleted[engineName] = true;
      engineCompletionTimes[engineName] = new Date().toISOString();
      
      // Update the in-memory analysisHistory object immediately
      // This ensures shouldRunEngine sees the latest state without needing to refetch
      analysisHistory.enginesCompleted = enginesCompleted;
      analysisHistory.engineCompletionTimes = engineCompletionTimes;
      
      // @ts-expect-error
      await prisma.analysisHistory.update({
        where: { id: analysisHistory.id },
        data: {
          enginesCompleted,
          engineCompletionTimes,
          // DON'T update lastAnalyzedMessageId here - only update at the end when analysis completes
          // This prevents later engines from thinking new messages were added
        },
      });
    };

    console.log(`🚀 Starting Sequential Micro-Engine Pipeline for ${personaName} (${reversedMessages.length} messages)`);

    // ============================================================================
    // ENGINE 1: PERSONA ENGINE
    // ============================================================================
    if (!shouldRunEngine('persona')) {
      console.log(`⏭️ [1/12] Persona Engine already complete, skipping...`);
    } else {
      console.log(`📊 [1/12] Running Persona Engine...`);
      try {
      const personaResult = await runPersonaEngine(
        reversedMessages.map((m: any) => ({ text: m.text, sender: m.sender })),
        userAlias,
        targetAlias,
        personaGoal,
        snapshotContext,
      );

      // Update targetPersona with personality snapshot
      if (personaResult.personalitySnapshot) {
        // @ts-expect-error
        await prisma.targetPersona.update({
          where: { id: targetPersonaId },
          data: {
            // Store in a way that can be retrieved later
            // Note: We'll store this in analysisHistory instead
          },
        });
      }

        await markEngineComplete('persona');
        console.log(`✅ Persona Engine complete`);
      } catch (error: any) {
        console.error(`✗ Persona Engine failed:`, error.message);
        // Continue with other engines even if persona engine fails
      }
    }

    // ============================================================================
    // ENGINE 2: RED-FLAG ENGINE
    // ============================================================================
    if (!shouldRunEngine('redFlag')) {
      console.log(`⏭️ [2/12] Red-Flag Engine already complete, skipping...`);
    } else {
      console.log(`📊 [2/12] Running Red-Flag Engine...`);
      try {
      const redFlagResult = await runRedFlagEngine(
        reversedMessages.map((m: any) => ({ 
          text: m.text, 
          sender: m.sender, 
          id: m.id, 
          signal: m.signal 
        })),
        userAlias,
        targetAlias,
        personaGoal,
        snapshotContext,
      );

      // Atomic database update: Update messages with red flags immediately
      for (const flag of redFlagResult.redFlags) {
        const messageIndex = parseInt(flag.messageId);
        if (messageIndex >= 0 && messageIndex < reversedMessages.length) {
          const message = reversedMessages[messageIndex];
          
          try {
            // @ts-expect-error
            await prisma.message.update({
              where: { id: message.id },
              data: {
                signal: 'red-flag',
                metadata: JSON.stringify({
                  reason: flag.reason,
                  tagType: 'red-flag',
                }),
              },
            });
            processed.push(message.id);
            console.log(`  ✓ Red flag stored for message ${message.id}`);
          } catch (updateError: any) {
            console.error(`  ✗ Failed to update message ${message.id}:`, updateError.message);
            failed.push(message.id);
          }
        }
      }

        await markEngineComplete('redFlag');
        console.log(`✅ Red-Flag Engine complete: ${redFlagResult.redFlags.length} flags found`);
      } catch (error: any) {
        console.error(`✗ Red-Flag Engine failed:`, error.message);
      }
    }

    // ============================================================================
    // ENGINE 2.5: COACHING NOTES ENGINE
    // ============================================================================
    if (!shouldRunEngine('coachingNotes')) {
      console.log(`⏭️ [2.5/12] Coaching Notes Engine already complete, skipping...`);
    } else {
      console.log(`📊 [2.5/12] Running Coaching Notes Engine...`);
      try {
      // Filter to only user messages without signals (coaching notes are for user's messages)
      const userMessages = reversedMessages
        .map((m: any, idx: number) => ({ 
          text: m.text, 
          sender: m.sender, 
          id: m.id, 
          signal: m.signal,
          originalIndex: idx,
        }))
        .filter((m: any) => (m.sender === userAlias || m.sender === 'user') && m.signal === null);
      
      const coachingNotesResult = await runCoachingNotesEngine(
        userMessages.map((m: any) => ({ 
          text: m.text, 
          sender: m.sender, 
          id: m.id, 
          signal: m.signal 
        })),
        userAlias,
        targetAlias,
        personaGoal,
        snapshotContext,
      );

      // Atomic database update: Update messages with coaching notes immediately
      for (const note of coachingNotesResult.coachingNotes) {
        const engineIndex = parseInt(note.messageId);
        if (engineIndex >= 0 && engineIndex < userMessages.length) {
          const filteredMessage = userMessages[engineIndex];
          const message = reversedMessages[filteredMessage.originalIndex];
          
          // Double-check signal locking (should already be filtered, but safety check)
          if (message.signal !== null) {
            console.log(`  ⏭️ Skipping message ${message.id} - already has signal: ${message.signal}`);
            continue;
          }
          
          try {
            // @ts-expect-error
            await prisma.message.update({
              where: { id: message.id },
              data: {
                signal: null, // Coaching notes don't set signal field
                metadata: JSON.stringify({
                  insight: note.insight,
                  audioScript: note.audioScript || '',
                  tagType: 'coaching-note',
                }),
              },
            });
            processed.push(message.id);
            console.log(`  ✓ Coaching note stored for message ${message.id}`);
          } catch (updateError: any) {
            console.error(`  ✗ Failed to update message ${message.id}:`, updateError.message);
            failed.push(message.id);
          }
        }
      }

        await markEngineComplete('coachingNotes');
        console.log(`✅ Coaching Notes Engine complete: ${coachingNotesResult.coachingNotes.length} notes found`);
      } catch (error: any) {
        console.error(`✗ Coaching Notes Engine failed:`, error.message);
      }
    }

    // ============================================================================
    // ENGINE 3: GREEN-FLAG ENGINE (with signal locking)
    // ============================================================================
    if (!shouldRunEngine('greenFlag')) {
      console.log(`⏭️ [3/12] Green-Flag Engine already complete, skipping...`);
    } else {
      console.log(`📊 [3/12] Running Green-Flag Engine (with signal locking)...`);
      try {
      // Filter messages without signals before passing to engine
      const messagesWithoutSignals = reversedMessages
        .map((m: any, idx: number) => ({ 
          text: m.text, 
          sender: m.sender, 
          id: m.id, 
          signal: m.signal,
          originalIndex: idx, // Track original index
        }))
        .filter((m: any) => m.signal === null);
      
      const greenFlagResult = await runGreenFlagEngine(
        messagesWithoutSignals.map((m: any) => ({ 
          text: m.text, 
          sender: m.sender, 
          id: m.id, 
          signal: m.signal 
        })),
        userAlias,
        targetAlias,
        personaGoal,
        snapshotContext,
      );

      // Atomic database update: Update messages with green flags immediately
      // Note: Green flags should have signal: null (stored only in metadata)
      for (const flag of greenFlagResult.greenFlags) {
        const engineIndex = parseInt(flag.messageId);
        if (engineIndex >= 0 && engineIndex < messagesWithoutSignals.length) {
          const filteredMessage = messagesWithoutSignals[engineIndex];
          const message = reversedMessages[filteredMessage.originalIndex];
          
          // Double-check signal locking (should already be filtered, but safety check)
          if (message.signal !== null) {
            console.log(`  ⏭️ Skipping message ${message.id} - already has signal: ${message.signal}`);
            continue;
          }
          
          try {
            // @ts-expect-error
            await prisma.message.update({
              where: { id: message.id },
              data: {
                signal: null, // Green flags don't set signal field
                metadata: JSON.stringify({
                  reason: flag.reason,
                  tagType: 'green-flag',
                }),
              },
            });
            processed.push(message.id);
            console.log(`  ✓ Green flag stored for message ${message.id}`);
          } catch (updateError: any) {
            console.error(`  ✗ Failed to update message ${message.id}:`, updateError.message);
            failed.push(message.id);
          }
        }
      }

        await markEngineComplete('greenFlag');
        console.log(`✅ Green-Flag Engine complete: ${greenFlagResult.greenFlags.length} flags found`);
      } catch (error: any) {
        console.error(`✗ Green-Flag Engine failed:`, error.message);
      }
    }

    // ============================================================================
    // ENGINE 4: OPPORTUNITY ENGINE (with signal locking)
    // ============================================================================
    if (!shouldRunEngine('opportunity')) {
      console.log(`⏭️ [4/12] Opportunity Engine already complete, skipping...`);
    } else {
      console.log(`📊 [4/12] Running Opportunity Engine (with signal locking)...`);
      try {
      // Filter messages without signals before passing to engine
      const messagesWithoutSignals = reversedMessages
        .map((m: any, idx: number) => ({ 
          text: m.text, 
          sender: m.sender, 
          id: m.id, 
          signal: m.signal,
          originalIndex: idx, // Track original index
        }))
        .filter((m: any) => m.signal === null);
      
      const opportunityResult = await runOpportunityEngine(
        messagesWithoutSignals.map((m: any) => ({ 
          text: m.text, 
          sender: m.sender, 
          id: m.id, 
          signal: m.signal 
        })),
        userAlias,
        targetAlias,
        personaGoal,
        snapshotContext,
      );

      // Atomic database update: Update messages with opportunities immediately
      for (const opp of opportunityResult.missedOpportunities) {
        const engineIndex = parseInt(opp.messageId);
        if (engineIndex >= 0 && engineIndex < messagesWithoutSignals.length) {
          const filteredMessage = messagesWithoutSignals[engineIndex];
          const message = reversedMessages[filteredMessage.originalIndex];
          
          // Double-check signal locking (should already be filtered, but safety check)
          if (message.signal !== null) {
            console.log(`  ⏭️ Skipping message ${message.id} - already has signal: ${message.signal}`);
            continue;
          }
          
          try {
            // @ts-expect-error
            await prisma.message.update({
              where: { id: message.id },
              data: {
                signal: 'missed-dive',
                metadata: JSON.stringify({
                  topic: opp.topic,
                  suggestion: opp.suggestion,
                  tagType: 'opportunity',
                }),
              },
            });
            processed.push(message.id);
            console.log(`  ✓ Opportunity stored for message ${message.id}`);
          } catch (updateError: any) {
            console.error(`  ✗ Failed to update message ${message.id}:`, updateError.message);
            failed.push(message.id);
          }
        }
      }

        await markEngineComplete('opportunity');
        console.log(`✅ Opportunity Engine complete: ${opportunityResult.missedOpportunities.length} opportunities found`);
      } catch (error: any) {
        console.error(`✗ Opportunity Engine failed:`, error.message);
      }
    }

    // ============================================================================
    // ENGINE 5: TIME INSIGHTS ENGINE
    // ============================================================================
    let timeInsights: any = null;
    if (!shouldRunEngine('timeInsights')) {
      console.log(`⏭️ [5/12] Time Insights Engine already complete, skipping...`);
    } else {
      console.log(`📊 [5/12] Running Time Insights Engine...`);
      try {
        timeInsights = await runTimeInsightsEngine(
        reversedMessages.map((m: any) => ({ 
          text: m.text, 
          sender: m.sender,
          createdAt: m.createdAt,
        })),
        userAlias,
        targetAlias,
      );

      // Update analysisHistory with time insights
      if (analysisHistory && timeInsights) {
        // @ts-expect-error
        await prisma.analysisHistory.update({
          where: { id: analysisHistory.id },
          data: {
            personalitySnapshot: {
              ...(typeof analysisHistory.personalitySnapshot === 'object' 
                ? analysisHistory.personalitySnapshot 
                : {}),
              timeInsights: timeInsights,
            },
          },
        });
      }

        await markEngineComplete('timeInsights');
        console.log(`✅ Time Insights Engine complete`);
      } catch (error: any) {
        console.error(`✗ Time Insights Engine failed:`, error.message);
      }
    }

    // ============================================================================
    // ENGINE 6: LEARNING ENGINE
    // ============================================================================
    let learning: any = null;
    if (!shouldRunEngine('learning')) {
      console.log(`⏭️ [6/12] Learning Engine already complete, skipping...`);
    } else {
      console.log(`📊 [6/12] Running Learning Engine...`);
      try {
        // Get personality snapshot from persona result or analysis history
        const personalitySnapshot = analysisHistory?.personalitySnapshot || {};
        
        learning = await runLearningEngine(
        reversedMessages.map((m: any) => ({ text: m.text, sender: m.sender })),
        userAlias,
        targetAlias,
        personaGoal,
        personalitySnapshot,
      );

      // Update analysisHistory with learning insights
      if (analysisHistory && learning) {
        // @ts-expect-error
        await prisma.analysisHistory.update({
          where: { id: analysisHistory.id },
          data: {
            // Store learning insights
            personalitySnapshot: {
              ...(typeof analysisHistory.personalitySnapshot === 'object' 
                ? analysisHistory.personalitySnapshot 
                : {}),
              keyLearnings: learning.keyLearnings,
              communicationPreferences: learning.communicationPreferences,
              emotionalProfile: learning.emotionalProfile,
            },
          },
        });
      }

        await markEngineComplete('learning');
        console.log(`✅ Learning Engine complete: ${learning?.keyLearnings?.length || 0} learnings`);
      } catch (error: any) {
        console.error(`✗ Learning Engine failed:`, error.message);
      }
    }

    // ============================================================================
    // ENGINE 7: VIBE ENGINE
    // ============================================================================
    let vibe: any = null;
    if (!shouldRunEngine('vibe')) {
      console.log(`⏭️ [7/12] Vibe Engine already complete, skipping...`);
    } else {
      console.log(`📊 [7/12] Running Vibe Engine...`);
      try {
        vibe = await runVibeEngine(
        reversedMessages.map((m: any) => ({ text: m.text, sender: m.sender })),
        userAlias,
        targetAlias,
        personaGoal,
      );

      // Update analysisHistory with vibe
      if (analysisHistory && vibe) {
        // @ts-expect-error
        await prisma.analysisHistory.update({
          where: { id: analysisHistory.id },
          data: {
            personalitySnapshot: {
              ...(typeof analysisHistory.personalitySnapshot === 'object' 
                ? analysisHistory.personalitySnapshot 
                : {}),
              energyLevel: vibe.currentVibe.energyLevel,
              warmthLevel: vibe.currentVibe.warmthLevel,
              vibe: vibe.currentVibe,
              vibeTrend: vibe.vibeTrend,
              vibeInsights: vibe.vibeInsights,
              vibeRecommendation: vibe.vibeRecommendation,
            },
            currentVibe: vibe.currentVibe.emotionalTone,
          },
        });
      }

        await markEngineComplete('vibe');
        console.log(`✅ Vibe Engine complete`);
      } catch (error: any) {
        console.error(`✗ Vibe Engine failed:`, error.message);
      }
    }

    // ============================================================================
    // ENGINE 8: GOAL PROGRESS ENGINE
    // ============================================================================
    let goalProgress: any = null;
    if (!shouldRunEngine('goalProgress')) {
      console.log(`⏭️ [8/12] Goal Progress Engine already complete, skipping...`);
    } else {
      console.log(`📊 [8/12] Running Goal Progress Engine...`);
      try {
        goalProgress = await runGoalProgressEngine(
        reversedMessages.map((m: any) => ({ text: m.text, sender: m.sender })),
        userAlias,
        targetAlias,
        personaGoal,
        relationshipArc,
      );

      // Update analysisHistory with goal progress
      if (analysisHistory && goalProgress) {
        // @ts-expect-error
        await prisma.analysisHistory.update({
          where: { id: analysisHistory.id },
          data: {
            actionPlan: {
              ...(typeof analysisHistory.actionPlan === 'object' 
                ? analysisHistory.actionPlan 
                : {}),
              goalProgress: `Progress: ${goalProgress.goalProgress.currentProgress}% - ${goalProgress.progressInsights[0] || 'Tracking progress'}`,
              nextSteps: goalProgress.nextSteps,
              obstacles: goalProgress.obstacles,
            },
          },
        });
      }

        await markEngineComplete('goalProgress');
        console.log(`✅ Goal Progress Engine complete: ${goalProgress?.goalProgress?.currentProgress || 0}% progress`);
      } catch (error: any) {
        console.error(`✗ Goal Progress Engine failed:`, error.message);
      }
    }

    // ============================================================================
    // ENGINE 9: NEXT MOVE ENGINE
    // ============================================================================
    let nextMove: any = null;
    if (!shouldRunEngine('nextMove')) {
      console.log(`⏭️ [9/12] Next Move Engine already complete, skipping...`);
    } else {
      console.log(`📊 [9/12] Running Next Move Engine...`);
      try {
        nextMove = await runNextMoveEngine(
        reversedMessages.map((m: any) => ({ text: m.text, sender: m.sender })),
        userAlias,
        targetAlias,
        personaGoal,
        {
          vibe,
          goalProgress,
          learning,
          timeInsights,
          relationshipArc,
        },
      );

      // Update analysisHistory with next move
      if (analysisHistory && nextMove) {
        // @ts-expect-error
        await prisma.analysisHistory.update({
          where: { id: analysisHistory.id },
          data: {
            actionPlan: {
              ...(typeof analysisHistory.actionPlan === 'object' 
                ? analysisHistory.actionPlan 
                : {}),
              tacticalMove: nextMove.nextMove.recommendedAction,
              nextMove: nextMove.nextMove.recommendedAction,
              nextLikelyMove: nextMove.nextLikelyMove,
              nextMoveDetails: nextMove.nextMove,
              strategicOptions: nextMove.strategicOptions,
              riskAssessment: nextMove.riskAssessment,
            },
          },
        });
      }

        await markEngineComplete('nextMove');
        console.log(`✅ Next Move Engine complete`);
      } catch (error: any) {
        console.error(`✗ Next Move Engine failed:`, error.message);
      }
    }

    // ============================================================================
    // ENGINE 10: STATS AND ACTION ENGINE (Refactored - Core Metrics Only)
    // ============================================================================
    if (!shouldRunEngine('stats')) {
      console.log(`⏭️ [10/12] Stats and Action Engine already complete, skipping...`);
    } else {
      console.log(`📊 [10/12] Running Stats and Action Engine...`);
      try {
        const statsResult = await runStatsAndActionEngine(
        reversedMessages.map((m: any) => ({ text: m.text, sender: m.sender })),
        userAlias,
        targetAlias,
        personaGoal,
        snapshotContext,
        relationshipArc,
      );

      // Update analysisHistory with stats and action plan
      if (analysisHistory) {
        // @ts-expect-error
        await prisma.analysisHistory.update({
          where: { id: analysisHistory.id },
          data: {
            personalitySnapshot: {
              ...(typeof analysisHistory.personalitySnapshot === 'object' 
                ? analysisHistory.personalitySnapshot 
                : {}),
              rapportScore: statsResult.rapportScore,
              energyLevel: statsResult.energyLevel,
              warmthLevel: statsResult.warmthLevel,
            },
            relationshipArc: statsResult.relationshipArc || relationshipArc,
            currentVibe: statsResult.recentSignal,
            actionPlan: statsResult.actionPlan,
            lastAnalysisRun: new Date(),
            messagesAnalyzed: processed.length,
            totalMessages,
          },
        });
      } else {
        // Create new analysis history
        // @ts-expect-error
        await prisma.analysisHistory.create({
          data: {
            targetPersonaId,
            personalitySnapshot: {
              rapportScore: statsResult.rapportScore,
              energyLevel: statsResult.energyLevel,
              warmthLevel: statsResult.warmthLevel,
            },
            relationshipArc: statsResult.relationshipArc || relationshipArc,
            currentVibe: statsResult.recentSignal,
            actionPlan: statsResult.actionPlan,
            analysisStatus: 'complete',
            messagesAnalyzed: processed.length,
            totalMessages,
            lastAnalysisRun: new Date(),
          },
        });
      }

        await markEngineComplete('stats');
        console.log(`✅ Stats and Action Engine complete`);
      } catch (error: any) {
        console.error(`✗ Stats and Action Engine failed:`, error.message);
      }
    }

    // ============================================================================
    // ENGINE 11: AUDIO BRIEFING ENGINE
    // ============================================================================
    if (!shouldRunEngine('audioBriefing')) {
      console.log(`⏭️ [11/12] Audio Briefing Engine already complete, skipping...`);
    } else {
      console.log(`📊 [11/12] Running Audio Briefing Engine...`);
      try {
        // Get tagged messages for audio script generation
      // @ts-expect-error
      const taggedMessages = await prisma.message.findMany({
        where: {
          targetPersonaId,
          metadata: { not: null },
        },
        select: {
          id: true,
          metadata: true,
          signal: true,
        },
        take: 100, // Get recent tagged messages
      });

      const enrichedTaggedMessages = taggedMessages
        .map((msg: any) => {
          try {
            const metadata = typeof msg.metadata === 'string' 
              ? JSON.parse(msg.metadata) 
              : msg.metadata;
            return {
              messageId: msg.id,
              tagType: metadata.tagType,
              insight: metadata.reason || metadata.suggestion || metadata.insight,
            };
          } catch {
            return null;
          }
        })
        .filter(Boolean);

      // Get latest stats for audio script
      // @ts-expect-error
      const latestAnalysis = await prisma.analysisHistory.findFirst({
        where: { targetPersonaId },
        orderBy: { timestamp: 'desc' },
      });

      const enrichedAnalysis = {
        rapportScore: latestAnalysis?.personalitySnapshot 
          ? (typeof latestAnalysis.personalitySnapshot === 'object' 
            ? (latestAnalysis.personalitySnapshot as any).rapportScore || 50 
            : 50)
          : 50,
        recentSignal: latestAnalysis?.currentVibe || 'Building connection',
        relationshipArc: latestAnalysis?.relationshipArc || relationshipArc,
        actionPlan: latestAnalysis?.actionPlan || {
          tacticalMove: 'Continue the conversation naturally',
          energyAdjustment: 'Maintain current energy level',
          goalProgress: 'Building connection steadily',
        },
        personalitySnapshot: latestAnalysis?.personalitySnapshot || {},
      };

      const audioScript = await runAudioBriefingEngine(
        personaName,
        enrichedAnalysis,
        enrichedTaggedMessages,
      );

      // Store audio script in analysisHistory (audio generation happens separately)
      if (analysisHistory) {
        // @ts-expect-error
        await prisma.analysisHistory.update({
          where: { id: analysisHistory.id },
          data: {
            // Store voiceScript in personalitySnapshot for now
            personalitySnapshot: {
              ...(typeof analysisHistory.personalitySnapshot === 'object' 
                ? analysisHistory.personalitySnapshot 
                : {}),
              voiceScript: audioScript,
            },
          },
        });
        }

        await markEngineComplete('audioBriefing');
        console.log(`✅ Audio Briefing Engine complete`);
      } catch (error: any) {
        console.error(`✗ Audio Briefing Engine failed:`, error.message);
        // Audio generation is non-critical, continue
      }
    }

    // Update final analysis status
    const status: "complete" | "partial" | "in-progress" = failed.length === 0 
      ? "complete" 
      : "partial";

    if (analysisHistory) {
      // @ts-expect-error
      await prisma.analysisHistory.update({
        where: { id: analysisHistory.id },
        data: {
          analysisStatus: status,
          messagesAnalyzed: processed.length,
          totalMessages,
          lastAnalysisRun: new Date(),
          failedMessageIds: failed.length > 0 ? JSON.stringify(failed) : null,
          // Ensure lastAnalyzedMessageId is set when analysis completes
          ...(lastMessageId && status === 'complete' ? { lastAnalyzedMessageId: lastMessageId } : {}),
        },
      });
    }

    // Trigger audio generation in background if analysis is complete
    if (status === 'complete') {
      try {
        const baseUrl =
          process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL
            ? `https://${process.env.VERCEL_URL}`
            : "http://localhost:3000";
        fetch(`${baseUrl}/api/analyze/generate-audio`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetPersonaId }),
        }).catch((err) => {
          console.error(
            `Failed to trigger audio generation for ${targetPersonaId}:`,
            err,
          );
        });
      } catch (e) {
        console.error(`Error triggering audio generation:`, e);
      }
    }

    console.log(`🎉 Sequential Micro-Engine Pipeline complete: ${processed.length} processed, ${failed.length} failed`);

    const result: AnalysisResult = {
      success: failed.length === 0,
      processed: processed.length,
      failed,
      status,
    };

    // Resolve the lock promise so waiting requests can proceed
    resolveLock?.(result);

    return result;
  } catch (error: any) {
    console.error("Error in progressive analysis:", error);
    const errorResult: AnalysisResult = {
      success: false,
      processed: 0,
      failed: [],
      status: "partial",
    };
    
    // Resolve the lock promise even on error
    resolveLock?.(errorResult);
    
    return errorResult;
  } finally {
    // Release lock
    analysisLocks.delete(lockKey);
    console.log(`🔓 Lock released for ${targetPersonaId}`);
  }
}

/**
 * Get messages needing analysis with pagination
 */
export async function getMessagesNeedingAnalysis(
  targetPersonaId: string,
  cursor?: string,
  limit: number = 100,
): Promise<{ messages: any[]; nextCursor: string | null; total: number }> {
  // @ts-expect-error
  const messages = await prisma.message.findMany({
    where: {
      targetPersonaId,
      ...(cursor ? { id: { gt: cursor } } : {}),
    },
    orderBy: {
      createdAt: "asc",
    },
    take: limit,
    select: {
      id: true,
      text: true,
      sender: true,
      signal: true,
      metadata: true,
      createdAt: true,
    },
  });

  // Filter messages needing insights
  const messagesNeedingInsights = messages.filter((msg: any) => {
    if (msg.signal && !msg.metadata) return true;
    if (msg.metadata) {
      try {
        const parsed = typeof msg.metadata === "string"
          ? JSON.parse(msg.metadata)
          : msg.metadata;
        const hasInsight = parsed.reason || parsed.suggestion || parsed.insight;
        return !hasInsight;
      } catch {
        return true;
      }
    }
    if (!msg.signal && !msg.metadata && msg.sender !== "user") return true;
    return false;
  });

  const nextCursor = messages.length > 0
    ? messages[messages.length - 1].id
    : null;

  // @ts-expect-error
  const total = await prisma.message.count({
    where: { targetPersonaId },
  });

  return {
    messages: messagesNeedingInsights,
    nextCursor,
    total,
  };
}
