import { GoogleGenAI } from '@google/genai';
import { CleanedChat } from './clean-and-limit-chat';

const ai = new GoogleGenAI({});

export interface AIParsedMessage {
  sender: string;
  text: string;
  timestamp?: string;
}

export interface AIParsedChat {
  participantA: string;
  participantB: string;
  messages: AIParsedMessage[];
  summary: string;
  confidence: number;
}

/**
 * Parse chat text using AI (Gemini) for robust handling of various formats
 */
export async function parseChatWithAI(
  rawText: string,
  connectionName?: string
): Promise<CleanedChat> {
  // Add timeout wrapper - reduced to 8 seconds for faster fallback
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('AI parsing timeout after 8 seconds')), 8000);
  });

  const parsePromise = (async () => {
    try {
      // Limit input to last 500 lines for faster processing
      const lines = rawText.split('\n');
      const limitedText = lines.slice(-500).join('\n');

      const systemPrompt = `You are an expert at parsing chat messages from various messaging apps (WhatsApp, iMessage, SMS, etc.).

Your task is to parse the raw chat text and extract structured message data.

IMPORTANT RULES:
1. Identify all unique participants/senders in the conversation
2. Extract each message with its sender and text content
3. Remove system messages (like "Messages are end-to-end encrypted", "image omitted", etc.)
4. Handle multi-line messages correctly
5. Parse timestamps if available (but they're optional)
6. If you see "You" or the user's name, that's participantA. The other person is participantB.
${connectionName ? `7. One of the participants should be "${connectionName}" - identify them as participantB.` : ''}

Return a JSON object with this EXACT structure:
{
  "participantA": "You" or the user's name,
  "participantB": "The other person's name",
  "messages": [
    {
      "sender": "participantA" or "participantB" (use the exact names you identified),
      "text": "The message text (cleaned, no timestamps or metadata)",
      "timestamp": "optional ISO date string if available"
    }
  ],
  "summary": "Brief summary like '45 messages between You and [Name] (recent)'",
  "confidence": 0.95
}

Only return valid JSON. No markdown, no code blocks, just the JSON object.`;

      const prompt = `${systemPrompt}\n\nRaw chat text:\n${limitedText}`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });

      const text = response.text.trim();

      // Extract JSON from response (handle markdown code blocks if present)
      let jsonText = text;
      const jsonMatch = text.match(/```(?:json)?\s*(\{[\s\S]*\})\s*```/) || text.match(/(\{[\s\S]*\})/);
      if (jsonMatch) {
        jsonText = jsonMatch[1] || jsonMatch[0];
      }

      const parsed: AIParsedChat = JSON.parse(jsonText);

      // Normalize sender names to 'user' for participantA
      const normalizedMessages = parsed.messages.map((msg) => ({
        sender: msg.sender === parsed.participantA ? 'user' : parsed.participantB,
        text: msg.text.trim(),
        timestamp: msg.timestamp ? new Date(msg.timestamp) : undefined,
      }));

      // Limit to most recent 45 messages for token efficiency
      const limitedMessages = normalizedMessages.slice(-45);

      return {
        participantA: parsed.participantA,
        participantB: parsed.participantB,
        messages: limitedMessages,
        summary: parsed.summary || `${limitedMessages.length} messages between ${parsed.participantA} and ${parsed.participantB}`,
        originalMessages: normalizedMessages.slice(-50), // Keep original for labeling
      };
    } catch (error) {
      console.error('Error parsing chat with AI:', error);
      throw new Error(`AI parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  })();

  return Promise.race([parsePromise, timeoutPromise]);
}

