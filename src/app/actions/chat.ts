'use server';

import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import { ParsedMessage } from '@/lib/chat-parser';
import { runProgressiveAnalysis } from '@/lib/progressive-analysis';

/**
 * Validate and deduplicate messages before syncing
 */
function validateAndDeduplicate(messages: ParsedMessage[]): ParsedMessage[] {
  const seen = new Set<string>();
  const validated: ParsedMessage[] = [];
  
  for (const msg of messages) {
    // Validate message has required fields
    if (!msg.text || typeof msg.text !== 'string' || msg.text.trim().length === 0) {
      continue; // Skip empty messages
    }
    
    if (!msg.sender || typeof msg.sender !== 'string' || msg.sender.trim().length === 0) {
      continue; // Skip messages without sender
    }
    
    // Normalize sender
    const normalizedSender = msg.sender === 'You' || msg.sender.toLowerCase() === 'me' 
      ? 'user' 
      : msg.sender.trim();
    
    // Create unique key for deduplication (sender + text + timestamp)
    const timestampKey = msg.timestamp?.getTime() || 0;
    const key = `${normalizedSender}-${msg.text.trim()}-${timestampKey}`;
    
    // Skip duplicates
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    
    validated.push({
      text: msg.text.trim(),
      sender: normalizedSender,
      timestamp: msg.timestamp,
    });
  }
  
  return validated;
}

export async function syncChatMessages(
  targetPersonaId: string,
  messages: ParsedMessage[]
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (!user || authError) {
      return { error: 'Not authenticated' };
    }

    // Verify persona belongs to user
    const persona = await prisma.targetPersona.findFirst({
      where: {
        id: targetPersonaId,
        userId: user.id,
      },
    });

    if (!persona) {
      return { error: 'Persona not found' };
    }

    // Validate and deduplicate messages
    const validatedMessages = validateAndDeduplicate(messages);
    
    if (validatedMessages.length === 0) {
      return { error: 'No valid messages to sync' };
    }

    // Sort messages by timestamp to ensure chronological order
    // Messages with timestamps come first, then those without (maintaining array order)
    const sortedMessages = [...validatedMessages].sort((a, b) => {
      if (a.timestamp && b.timestamp) {
        return a.timestamp.getTime() - b.timestamp.getTime();
      }
      if (a.timestamp) return -1; // Messages with timestamps come first
      if (b.timestamp) return 1;
      return 0; // Maintain original order for messages without timestamps
    });

    // Create messages - use parsed timestamps from WhatsApp format
    const now = new Date();
    const messagesToCreate = sortedMessages.map((msg) => {
      if (!msg.timestamp) {
        console.warn(`Message without timestamp: "${msg.text.substring(0, 50)}..." - using current time`);
      }
      return {
        targetPersonaId,
        text: msg.text,
        sender: msg.sender,
        // Use parsed timestamp from WhatsApp format, or current time if not available
        createdAt: msg.timestamp || now,
      };
    });

    const created = await prisma.message.createMany({
      data: messagesToCreate,
      skipDuplicates: true,
    });

    // Trigger progressive analysis in background after successful sync
    if (created.count > 0) {
      (async () => {
        try {
          await runProgressiveAnalysis({
            targetPersonaId,
            personaName: persona.name,
            personaGoal: persona.goal || undefined,
            snapshotContext: persona.context || undefined,
            relationshipArc: undefined,
            batchSize: 25,
            maxRetries: 3,
            retryDelay: 2000,
          });
        } catch (error) {
          console.error('Error triggering progressive analysis after message sync:', error);
        }
      })();
    }

    return { 
      success: true, 
      count: created.count,
      total: validatedMessages.length,
      duplicates: messages.length - validatedMessages.length,
    };
  } catch (error: any) {
    console.error('Error syncing chat messages:', error);
    return { error: 'Failed to sync messages', details: error.message };
  }
}

