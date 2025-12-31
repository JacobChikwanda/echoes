import { parseChatData, ParsedMessage } from './chat-parser';
import { syncChatMessages } from '@/app/actions/chat';

export async function syncChatData(
  targetPersonaId: string,
  rawText: string,
  connectionName?: string
): Promise<{ success: boolean; count?: number; error?: string }> {
  try {
    // Parse the chat data with connection name for proper sender identification
    const parsedMessages = parseChatData(rawText, connectionName);

    if (parsedMessages.length === 0) {
      return { success: false, error: 'No messages found in the text' };
    }

    // Sync to database
    const result = await syncChatMessages(targetPersonaId, parsedMessages);

    if (result.error) {
      return { success: false, error: result.error };
    }

    return { success: true, count: result.count || 0 };
  } catch (error: any) {
    console.error('Error syncing chat data:', error);
    return { success: false, error: error.message || 'Failed to sync chat data' };
  }
}

