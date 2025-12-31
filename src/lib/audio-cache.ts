import { createHash } from 'crypto';
import { prisma } from './prisma';
import { createServiceClient } from './supabase/service';

/**
 * Generate SHA256 hash of text content for caching
 */
export function hashText(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

/**
 * Check if audio exists for a given text hash
 */
export async function getCachedAudioUrl(
  personaId: string,
  textHash: string
): Promise<string | null> {
  try {
    // Check database for existing analysis with this hash
    const cachedAnalysis = await prisma.analysisHistory.findFirst({
      where: {
        targetPersonaId: personaId,
        analysisTextHash: textHash,
      },
      orderBy: {
        timestamp: 'desc',
      },
      select: {
        audioUrl: true,
      },
    });

    if (cachedAnalysis?.audioUrl) {
      // Verify file still exists in storage
      const serviceClient = createServiceClient();
      const fileName = cachedAnalysis.audioUrl.split('/').pop() || '';
      
      if (fileName) {
        const { data: fileData } = await serviceClient.storage
          .from('echoes-audio')
          .list('', {
            search: fileName,
          });

        if (fileData && fileData.length > 0) {
          return cachedAnalysis.audioUrl;
        }
      }
    }

    return null;
  } catch (error) {
    console.error('Error checking cached audio:', error);
    return null;
  }
}

/**
 * Check daily audio generation limit for a connection
 * Returns: { canGenerate: boolean, countToday: number, limit: number }
 */
export async function checkDailyAudioLimit(
  personaId: string
): Promise<{ canGenerate: boolean; countToday: number; limit: number }> {
  const limit = 2; // Max 2 new generations per day
  
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Count audio generations today (where audioUrl was set)
    const todayAnalyses = await prisma.analysisHistory.findMany({
      where: {
        targetPersonaId: personaId,
        timestamp: {
          gte: today,
          lt: tomorrow,
        },
        audioUrl: {
          not: null,
        },
      },
      select: {
        id: true,
        analysisTextHash: true,
      },
    });

    // Count unique hashes (each hash = one generation)
    const uniqueHashes = new Set(
      todayAnalyses
        .map((a) => a.analysisTextHash)
        .filter((h): h is string => h !== null)
    );

    const countToday = uniqueHashes.size;

    return {
      canGenerate: countToday < limit,
      countToday,
      limit,
    };
  } catch (error) {
    console.error('Error checking daily audio limit:', error);
    // On error, allow generation (fail open)
    return {
      canGenerate: true,
      countToday: 0,
      limit,
    };
  }
}

/**
 * Check if 3+ new messages have been added since last analysis
 */
export async function hasNewMessages(
  personaId: string,
  currentMessageCount: number
): Promise<boolean> {
  try {
    const latestAnalysis = await prisma.analysisHistory.findFirst({
      where: {
        targetPersonaId: personaId,
      },
      orderBy: {
        timestamp: 'desc',
      },
      select: {
        lastAnalyzedMessageId: true,
        timestamp: true,
      },
    });

    if (!latestAnalysis || !latestAnalysis.lastAnalyzedMessageId) {
      // No previous analysis - consider it new
      return currentMessageCount >= 3;
    }

    // Count messages after the last analyzed message
    const messagesAfterAnalysis = await prisma.message.count({
      where: {
        targetPersonaId: personaId,
        id: {
          gt: latestAnalysis.lastAnalyzedMessageId,
        },
      },
    });

    return messagesAfterAnalysis >= 3;
  } catch (error) {
    console.error('Error checking new messages:', error);
    // On error, allow generation
    return true;
  }
}

