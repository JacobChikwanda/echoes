import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

/**
 * Recursively transforms object keys from snake_case to camelCase
 * This fixes Zod validation errors when Gemini returns snake_case (e.g., 'red_flags')
 */
function toCamelCase(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }
  
  if (Array.isArray(obj)) {
    return obj.map(item => toCamelCase(item));
  }
  
  if (typeof obj === 'object' && obj.constructor === Object) {
    const camelCaseObj: any = {};
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        // Convert snake_case to camelCase
        const camelKey = key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
        camelCaseObj[camelKey] = toCamelCase(obj[key]);
      }
    }
    return camelCaseObj;
  }
  
  return obj;
}

/**
 * Normalizes Gemini response to match expected schema structure
 * Converts string arrays to object arrays and ensures required fields exist
 */
function normalizeGeminiResponse(parsed: any): any {
  const normalized: any = { ...parsed };
  
  // Convert string arrays to object arrays for redFlags, greenFlags, missedOpportunities
  if (Array.isArray(normalized.redFlags)) {
    normalized.redFlags = normalized.redFlags
      .filter((item: any) => item !== null && item !== undefined)
      .map((item: any) => {
        if (typeof item === 'string') {
          // Extract messageId from string if present (e.g., "message [2] ..." or "messageId: '2'")
          const messageIdMatch = item.match(/\[(\d+)\]|messageId:\s*['"](\d+)['"]/i);
          const messageId = messageIdMatch ? (messageIdMatch[1] || messageIdMatch[2]) : '0';
          return { messageId, reason: item };
        }
        // Normalize object: map alternative field names to 'reason'
        if (typeof item === 'object' && item !== null) {
          const messageId = item.messageId || item.message_id || '0';
          const reason = item.reason || item.text || item.analysis || item.insight || item.description || '';
          return { messageId: String(messageId), reason: String(reason) };
        }
        return item;
      });
  }
  
  if (Array.isArray(normalized.greenFlags)) {
    normalized.greenFlags = normalized.greenFlags
      .filter((item: any) => item !== null && item !== undefined)
      .map((item: any) => {
        if (typeof item === 'string') {
          const messageIdMatch = item.match(/\[(\d+)\]|messageId:\s*['"](\d+)['"]/i);
          const messageId = messageIdMatch ? (messageIdMatch[1] || messageIdMatch[2]) : '0';
          return { messageId, reason: item };
        }
        // Normalize object: map alternative field names to 'reason'
        if (typeof item === 'object' && item !== null) {
          const messageId = item.messageId || item.message_id || '0';
          const reason = item.reason || item.text || item.analysis || item.insight || item.description || '';
          return { messageId: String(messageId), reason: String(reason) };
        }
        return item;
      });
  }
  
  if (Array.isArray(normalized.missedOpportunities)) {
    normalized.missedOpportunities = normalized.missedOpportunities
      .filter((item: any) => item !== null && item !== undefined)
      .map((item: any) => {
        if (typeof item === 'string') {
          const messageIdMatch = item.match(/\[(\d+)\]|messageId:\s*['"](\d+)['"]/i);
          const messageId = messageIdMatch ? (messageIdMatch[1] || messageIdMatch[2]) : '0';
          // Try to extract topic and suggestion from string
          const parts = item.split(/\.\s+/);
          const topic = parts[0] || 'Connection opportunity';
          const suggestion = parts.slice(1).join('. ') || item;
          return { messageId, topic, suggestion };
        }
        // Normalize object: map alternative field names
        if (typeof item === 'object' && item !== null) {
          const messageId = item.messageId || item.message_id || '0';
          const topic = item.topic || item.subject || item.theme || 'Connection opportunity';
          const suggestion = item.suggestion || item.advice || item.recommendation || item.text || item.analysis || item.insight || '';
          return { messageId: String(messageId), topic: String(topic), suggestion: String(suggestion) };
        }
        return item;
      });
  }
  
  // Normalize coaching notes - map alternative field names
  if (Array.isArray(normalized.coachingNotes)) {
    normalized.coachingNotes = normalized.coachingNotes
      .filter((item: any) => item !== null && item !== undefined)
      .map((item: any) => {
        if (typeof item === 'string') {
          // Extract messageId from string if present
          const messageIdMatch = item.match(/\[(\d+)\]|messageId:\s*['"](\d+)['"]/i);
          const messageId = messageIdMatch ? (messageIdMatch[1] || messageIdMatch[2]) : '0';
          return { messageId, insight: item, audioScript: item };
        }
        // Normalize object: map alternative field names
        if (typeof item === 'object' && item !== null) {
          const messageId = item.messageId || item.message_id || '0';
          const insight = item.insight || item.advice || item.tip || item.note || item.text || item.description || item.reason || '';
          const audioScript = item.audioScript || item.audio_script || item.script || insight || '';
          return { messageId: String(messageId), insight: String(insight), audioScript: String(audioScript) };
        }
        return item;
      });
  }
  
  // Ensure required arrays exist
  if (!Array.isArray(normalized.redFlags)) {
    normalized.redFlags = [];
  }
  
  if (!Array.isArray(normalized.greenFlags)) {
    normalized.greenFlags = [];
  }
  
  if (!Array.isArray(normalized.missedOpportunities)) {
    normalized.missedOpportunities = [];
  }
  
  if (!Array.isArray(normalized.coachingNotes)) {
    normalized.coachingNotes = [];
  }
  
  // Normalize personalitySnapshot.interests (sometimes comes as string)
  if (normalized.personalitySnapshot) {
    if (typeof normalized.personalitySnapshot.interests === 'string') {
      // Try to parse as comma-separated or split by common delimiters
      const interestsStr = normalized.personalitySnapshot.interests;
      normalized.personalitySnapshot.interests = interestsStr
        .split(/[,;]|\sand\s/i)
        .map((s: string) => s.trim())
        .filter((s: string) => s.length > 0);
    } else if (!Array.isArray(normalized.personalitySnapshot.interests)) {
      normalized.personalitySnapshot.interests = [];
    }
  }
  
  // Normalize relationshipArc.trend (ensure valid enum value)
  if (normalized.relationshipArc) {
    const validTrends = ['deepening', 'stalling', 'stable'];
    if (normalized.relationshipArc.trend && !validTrends.includes(normalized.relationshipArc.trend)) {
      // Try to map common variations
      const trendLower = String(normalized.relationshipArc.trend).toLowerCase();
      if (trendLower.includes('deepen') || trendLower.includes('improve') || trendLower.includes('grow') || trendLower.includes('better')) {
        normalized.relationshipArc.trend = 'deepening';
      } else if (trendLower.includes('stall') || trendLower.includes('plateau') || trendLower.includes('stuck') || trendLower.includes('decline') || trendLower.includes('worse')) {
        normalized.relationshipArc.trend = 'stalling';
      } else {
        normalized.relationshipArc.trend = 'stable';
      }
    } else if (!normalized.relationshipArc.trend) {
      normalized.relationshipArc.trend = 'stable'; // Default
    }
  }
  
  // Ensure required numeric fields have defaults
  if (typeof normalized.energyLevel !== 'number') {
    normalized.energyLevel = 50; // Default neutral energy
  }
  
  if (typeof normalized.warmthLevel !== 'number') {
    normalized.warmthLevel = 50; // Default neutral warmth
  }
  
  if (typeof normalized.rapportScore !== 'number') {
    // Calculate from energy and warmth if available, otherwise default
    normalized.rapportScore = Math.round((normalized.energyLevel + normalized.warmthLevel) / 2);
  }
  
  if (!Array.isArray(normalized.coachingNotes)) {
    normalized.coachingNotes = [];
  }
  
  if (!normalized.actionPlan) {
    normalized.actionPlan = {
      tacticalMove: normalized.nextMove || 'Continue the conversation naturally',
      energyAdjustment: 'Maintain current energy level',
      goalProgress: 'Building connection steadily',
    };
  }
  
  if (!normalized.nextMove) {
    normalized.nextMove = 'Continue the conversation naturally';
  }
  
  if (!normalized.nextLikelyMove) {
    normalized.nextLikelyMove = 'They will likely respond positively';
  }
  
  if (!normalized.recentSignal) {
    normalized.recentSignal = normalized.nextMove || 'Building connection';
  }
  
  if (!normalized.voiceScript) {
    normalized.voiceScript = normalized.nextMove || 'Continue building your connection naturally';
  }
  
  return normalized;
}

// Define Zod schemas for structured output
const redFlagSchema = z.object({
  messageId: z.string().describe('The message index or ID this red flag refers to.'),
  reason: z.string().describe('Explanation of why this is a red flag, including specific behavior/words/phrases/emojis.'),
});

const greenFlagSchema = z.object({
  messageId: z.string().describe('The message index or ID this green flag refers to.'),
  reason: z.string().describe('Explanation of the positive signal, including specific behavior/words/phrases/emojis.'),
});

const missedOpportunitySchema = z.object({
  messageId: z.string().describe('The message index or ID this missed opportunity refers to.'),
  topic: z.string().describe('The topic that could have been explored.'),
  suggestion: z.string().describe('The exact question or approach that could have been used to deepen the connection.'),
});

const coachingNoteSchema = z.object({
  messageId: z.string().describe('The message index or ID this coaching note refers to.'),
  insight: z.string().describe('Actionable coaching insight for the user.'),
  audioScript: z.string().describe('A brief audio script version of the insight.'),
});

const actionPlanSchema = z.object({
  tacticalMove: z.string().describe('The next tactical move the user should make.'),
  energyAdjustment: z.string().describe('How the user should adjust their energy level.'),
  goalProgress: z.string().describe('Progress update on the relationship goal.'),
});

const personalitySnapshotSchema = z.object({
  communicationStyle: z.string().optional().describe('How the person communicates.'),
  emotionalPatterns: z.string().optional().describe('Emotional patterns observed.'),
  interests: z.array(z.string()).optional().describe('Interests identified from conversations.'),
  responsePatterns: z.string().optional().describe('How the person typically responds.'),
});

const relationshipArcSchema = z.object({
  currentState: z.string().describe('Current state of the relationship.'),
  trend: z.enum(['deepening', 'stalling', 'stable']).describe('Trend of the relationship.'),
  emotionalState: z.string().describe('Current emotional state.'),
});

const analysisResponseSchema = z.object({
  redFlags: z.array(redFlagSchema).describe('Array of red flags identified in the conversation.'),
  greenFlags: z.array(greenFlagSchema).describe('Array of green flags identified in the conversation.'),
  missedOpportunities: z.array(missedOpportunitySchema).describe('Array of missed opportunities where deeper questions could have been asked.'),
  rapportScore: z.number().min(0).max(100).describe('Rapport score from 0-100.'),
  energyLevel: z.number().min(0).max(100).describe('Energy level from 0-100.'),
  warmthLevel: z.number().min(0).max(100).describe('Warmth level from 0-100.'),
  coachingNotes: z.array(coachingNoteSchema).describe('Array of coaching notes with actionable insights.'),
  actionPlan: actionPlanSchema.describe('Action plan for the user.'),
  nextMove: z.string().describe('Suggested next move for the user.'),
  nextLikelyMove: z.string().describe('Prediction of how the other person will likely respond.'),
  recentSignal: z.string().describe('Most recent signal detected in the conversation.'),
  voiceScript: z.string().describe('Voice script for audio playback.'),
  personalitySnapshot: personalitySnapshotSchema.optional().describe('Personality insights about the person.'),
  successRate: z.number().min(0).max(100).optional().describe('Success rate from 0-100.'),
  growthRate: z.number().min(0).max(100).optional().describe('Growth rate from 0-100.'),
  relationshipArc: relationshipArcSchema.optional().describe('Relationship arc tracking progression over time.'),
});

function getGoalContext(goal?: string): string {
  if (!goal) return '';
  
  const contexts: Record<string, string> = {
    'winning-them-over': 'IMPORTANT: The user\'s goal is romantic interest/attraction. Focus on signals of mutual interest, chemistry, and opportunities to deepen romantic connection. Avoid platonic advice. If the goal is "winning them over", prioritize romantic signals and opportunities.',
    'better-friend': 'IMPORTANT: The user\'s goal is to be a better friend. Focus on friendship dynamics, support, and maintaining healthy platonic relationships. Avoid romantic advice. Provide friendship-focused insights.',
    'fixing-misunderstanding': 'IMPORTANT: The user\'s goal is conflict resolution. Focus on communication breakdowns, misunderstandings, and how to repair the relationship. Provide constructive, empathetic advice for resolving conflicts.',
    'checking-vibes': 'IMPORTANT: The user wants to understand the overall relationship dynamic. Provide balanced, objective analysis of both positive and concerning signals.',
    'professional': 'IMPORTANT: The user\'s goal is professional/formal communication. Focus on respect, boundaries, and appropriate workplace dynamics. Avoid personal/romantic advice.',
  };
  return contexts[goal] || '';
}

export async function analyzeMessages(
  messages: Array<{ text: string; sender: string }>,
  goal?: string,
  snapshotContext?: string,
  targetName?: string,
  relationshipArc?: any
) {
  const goalContext = getGoalContext(goal);
  
  // System instruction: Define the AI's role and expertise (moved from prompt to system level)
  const systemInstruction = `You are an expert Relationship Coach with a perfect memory. You are analyzing new messages for ${targetName || 'the person'}. 

${snapshotContext ? `\nCONTEXT FROM MEMORY:\n${snapshotContext}` : ''}

${relationshipArc ? `\nRELATIONSHIP ARC:\n${JSON.stringify(relationshipArc)}\n\nAnalyze how these NEW messages change the arc. Is the connection deepening or stalling based on the goal of ${goal || 'building connection'}?` : ''}

CRITICAL: CONTEXT & EMOTIONAL AWARENESS
- PAY ATTENTION TO EMOJIS: Emojis are crucial for understanding emotion, sarcasm, and tone. 😂 means joking/laughing, 😊 means happy/positive, 😒 means annoyed/sarcastic, ❤️ means affection, 🤦 means frustration, 😏 means playful/flirty, 😐 means neutral/unimpressed, etc. Analyze emoji usage patterns to understand emotional state. Multiple emojis (like 😂❤️) combine meanings. Emojis must be preserved exactly as they appear in the raw text.
- UNDERSTAND SARCASM: Look for cues like emojis, punctuation (!!!, ???), or phrases that contradict the literal meaning. "Oh great 😒" is sarcasm, not genuine enthusiasm. "Sure 😂" often means they're joking or being dismissive.
- ANALYZE MESSAGE BLOCKS: Don't analyze messages in isolation. Read the conversation as a FLOW. A series of short messages might indicate excitement or urgency. Long messages might indicate seriousness or deep thought. Multiple messages in quick succession shows higher engagement.
- SENTIMENT DETECTION: Determine if the conversation is:
  * JOKING/PLAYFUL: Light-hearted, teasing, using humor, laughing emojis (😂, 😆, 🤣)
  * SERIOUS: Deep, meaningful, important topics, few or no emojis, longer messages
  * CASUAL: Everyday conversation, relaxed, occasional emojis
  * TENSE: Conflict, disagreement, discomfort, negative emojis (😒, 🙄, 😤)
  * FLIRTATIOUS: Romantic interest, playful teasing with romantic undertones, heart emojis (❤️, 💕, 😘)
- HOLISTIC INTENT: Understand the OVERALL flow and context. If someone sends "lol 😂" after a serious message, they might be deflecting or trying to lighten the mood. If they send multiple messages quickly, they might be excited or anxious. If they go from many emojis to none, something changed.
- EMOTIONAL PATTERNS: Track emotional shifts. If someone goes from 😊 to 😒, something changed. If they use more emojis than usual, they might be more engaged. If they suddenly stop using emojis, they might be pulling back or being serious.
- CONTEXTUAL UNDERSTANDING: A message that seems neutral alone might be sarcastic when read with previous messages. "Okay" after a long explanation might be dismissive. "Okay 😊" is more positive.

CRITICAL INSTRUCTIONS FOR INSIGHTS:
- IMPORTANT: Write all insights from the APP USER's perspective (the person reading this analysis)
- Use "you" to refer to the app user, not "the user" or "user"
- Use "${targetName || 'the person'}" or "they" to refer to the other person in the conversation
- Be SPECIFIC and ACTIONABLE. Avoid generic phrases like "shows concern" or "positive signal"
- Reference EMOJIS and TONE in your analysis: "They used 😂 which suggests they're joking around" or "The lack of emojis in their response might indicate they're being serious"
- For red flags: Explain WHAT specific behavior/word/phrase/emoji is concerning and WHY it matters in context (e.g., "They said 'Oh yeah I get it 😒' - the eye-roll emoji suggests they might be annoyed or dismissive")
- For green flags: Identify the EXACT positive signal including emoji usage (e.g., "they sent 'That sounds amazing! 😊❤️' - the combination of enthusiasm and heart emoji shows genuine interest")
- For missed opportunities: Provide the EXACT question you could have asked and WHY it would advance the goal, considering the emotional context
- Reference specific message content, emojis, and tone when possible
- Make insights personal to this conversation, not generic relationship advice
- Consider the BLOCK of messages together - if they sent 3 quick messages, that's different from 1 long message
- DIALOGUE QUOTING: When quoting dialogue or speech, use single quotes (') to avoid any interference with the JSON structure. Example: "They said 'I don't know' which sounds dismissive."
- EMOJI PRESERVATION: Emojis must be preserved exactly as they appear in the raw text. Do not modify, remove, or replace emojis.

Analyze the following conversation and identify:
1. Red flags (passive aggression, dismissiveness, avoidance, mixed signals, low effort responses, negative emoji usage)
2. Green flags (engagement, vulnerability, positive signals, reciprocity, enthusiasm, positive emoji usage)
3. Missed opportunities (where deeper questions could have been asked to advance the goal)
4. Coaching notes (ACTIONABLE insights for the user - what they should do differently, what worked well, specific advice based on this conversation. Each coaching note must reference a specific message and provide concrete, actionable guidance. Examples: "When they sent 'Okay 😒', you could have asked 'What's on your mind?' to show you noticed their tone" or "Your message 'That sounds great! 😊' matched their energy perfectly - keep this up")
5. Personality traits and patterns (communication style, emotional patterns, interests, emoji usage patterns)
6. Energy level (0-100) - how engaged/enthusiastic the person is (consider emoji frequency and message length)
7. Warmth level (0-100) - how warm/affectionate the person is (consider heart emojis, affectionate language)
8. Predictions for how they might respond to different user inputs
9. Emotional tone of the conversation (joking, serious, casual, tense, flirtatious)

${goalContext}
${snapshotContext ? `\n${snapshotContext}` : ''}`;

  // Format conversation with message indices for batch analysis
  // Use index as messageId for batch processing - CRITICAL: AI must use these exact indices [0], [1], [2] to map back to database message IDs
  const conversationText = messages
    .map((msg, idx) => `[${idx}] ${msg.sender}: ${msg.text}`)
    .join('\n');

  const batchNote = messages.length > 1 
    ? `\n\nCRITICAL: This is a batch of ${messages.length} messages. You MUST use the EXACT index numbers [0], [1], [2], etc. as the messageId in your response. These indices map directly to database message IDs. For example, if you identify a red flag in the first message, use messageId: "0". If it's in the second message, use messageId: "1". Analyze each message in context of the entire batch.`
    : `\n\nCRITICAL: Use the message index [0] as the messageId in your response. This index maps directly to the database message ID.`;

  // Combine system instruction with prompt since systemInstruction is not supported in the API
  const prompt = `${systemInstruction}\n\n${batchNote}\n\nConversation:\n${conversationText}`;

  const defaultStructure = {
    redFlags: [],
    greenFlags: [],
    missedOpportunities: [],
    nextMove: 'Continue the conversation naturally',
    nextLikelyMove: 'They will likely respond positively',
    rapportScore: 50,
    energyLevel: 50,
    warmthLevel: 50,
    recentSignal: 'Building connection',
    voiceScript: 'Continue building your connection naturally',
    personalitySnapshot: {},
    coachingNotes: [],
    actionPlan: {
      tacticalMove: 'Continue the conversation naturally',
      energyAdjustment: 'Maintain current energy level',
      goalProgress: 'Building connection steadily',
    },
    successRate: 50,
    growthRate: 50,
    relationshipArc: {
      currentState: 'Building connection',
      trend: 'stable' as const,
      emotionalState: 'Neutral',
    },
  };

  try {
    // Convert Zod schema to JSON schema for Gemini API
    // @ts-expect-error - zod-to-json-schema has type compatibility issues with zod 4.x, but works at runtime
    const jsonSchema = zodToJsonSchema(analysisResponseSchema, { name: 'AnalysisResponse' }) as any;
    
    // #region agent log
    fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'gemini.ts:212',message:'JSON schema generated',data:{schemaType:jsonSchema.type,schemaKeys:Object.keys(jsonSchema.properties || {}),requiredFields:jsonSchema.required || [],schemaString:JSON.stringify(jsonSchema).substring(0,500)},timestamp:Date.now(),sessionId:'debug-session',runId:'run2',hypothesisId:'A'})}).catch(()=>{});
    // #endregion
    
    // Ensure schema has proper structure for Gemini
    const geminiSchema: any = {
      type: jsonSchema.type || 'object',
      properties: jsonSchema.properties || {},
      required: jsonSchema.required || [],
    };
    
    // Use models.generateContent with JSON response format
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: geminiSchema,
      },
    });
    
    const text = response.text || '';
    
    // #region agent log
    fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'gemini.ts:225',message:'Raw response received',data:{textLength:text.length,textPreview:text.substring(0,200)},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'B'})}).catch(()=>{});
    // #endregion
    
    if (!text) {
      console.warn('Empty response from Gemini, using defaults');
      return defaultStructure;
    }
    
    try {
      // Extract only JSON block using strict regex (fixes 'Unexpected token H' errors from conversational preamble)
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new SyntaxError('No JSON block found in response');
      }
      
      // Parse JSON response
      const parsed = JSON.parse(jsonMatch[0]);
      
      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'gemini.ts:239',message:'JSON parsed before camelCase',data:{parsedKeys:Object.keys(parsed),redFlagsType:Array.isArray(parsed.red_flags)?(parsed.red_flags[0]?typeof parsed.red_flags[0]:'empty'):typeof parsed.red_flags,redFlagsLength:Array.isArray(parsed.red_flags)?parsed.red_flags.length:'not-array'},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'C'})}).catch(()=>{});
      // #endregion
      
      // Transform snake_case to camelCase before Zod validation (fixes 'expected array, received undefined' errors)
      const camelCaseParsed = toCamelCase(parsed);
      
      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'gemini.ts:242',message:'After camelCase transformation',data:{camelKeys:Object.keys(camelCaseParsed),redFlagsType:Array.isArray(camelCaseParsed.redFlags)?(camelCaseParsed.redFlags[0]?typeof camelCaseParsed.redFlags[0]:'empty'):typeof camelCaseParsed.redFlags,redFlagsLength:Array.isArray(camelCaseParsed.redFlags)?camelCaseParsed.redFlags.length:'not-array',hasRapportScore:'rapportScore' in camelCaseParsed,hasCoachingNotes:'coachingNotes' in camelCaseParsed},timestamp:Date.now(),sessionId:'debug-session',runId:'run2',hypothesisId:'D'})}).catch(()=>{});
      // #endregion
      
      // Transform string arrays to object arrays if needed (Gemini sometimes returns strings instead of objects)
      const normalized = normalizeGeminiResponse(camelCaseParsed);
      
      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'gemini.ts:247',message:'After normalization',data:{redFlagsType:Array.isArray(normalized.redFlags)?(normalized.redFlags[0]?typeof normalized.redFlags[0]:'empty'):typeof normalized.redFlags,redFlagsLength:Array.isArray(normalized.redFlags)?normalized.redFlags.length:'not-array',redFlag0Keys:Array.isArray(normalized.redFlags)&&normalized.redFlags[0]?Object.keys(normalized.redFlags[0]):[],coachingNotesLength:Array.isArray(normalized.coachingNotes)?normalized.coachingNotes.length:'not-array',coachingNote0Keys:Array.isArray(normalized.coachingNotes)&&normalized.coachingNotes[0]?Object.keys(normalized.coachingNotes[0]):[],coachingNote0HasInsight:Array.isArray(normalized.coachingNotes)&&normalized.coachingNotes[0]?'insight' in normalized.coachingNotes[0]:false,coachingNote0HasAudioScript:Array.isArray(normalized.coachingNotes)&&normalized.coachingNotes[0]?'audioScript' in normalized.coachingNotes[0]:false,hasRapportScore:'rapportScore' in normalized,hasCoachingNotes:'coachingNotes' in normalized},timestamp:Date.now(),sessionId:'debug-session',runId:'run2',hypothesisId:'F'})}).catch(()=>{});
      // #endregion
      
      // Validate and parse with Zod schema
      const validated = analysisResponseSchema.parse(normalized);
      
      // Merge with defaults to ensure all required fields exist
      return {
        ...defaultStructure,
        ...validated,
        redFlags: validated.redFlags || [],
        greenFlags: validated.greenFlags || [],
        missedOpportunities: validated.missedOpportunities || [],
        coachingNotes: validated.coachingNotes || [],
        rapportScore: validated.rapportScore ?? defaultStructure.rapportScore,
        energyLevel: validated.energyLevel ?? defaultStructure.energyLevel,
        warmthLevel: validated.warmthLevel ?? defaultStructure.warmthLevel,
        actionPlan: validated.actionPlan || defaultStructure.actionPlan,
        relationshipArc: validated.relationshipArc || defaultStructure.relationshipArc,
      };
    } catch (parseError) {
      // #region agent log
      fetch('http://127.0.0.1:7245/ingest/bda77db8-a20e-45c6-89a7-5fa0a60fcb63',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'gemini.ts:261',message:'Zod validation error',data:{errorType:parseError instanceof Error?parseError.constructor.name:'unknown',errorMessage:parseError instanceof Error?parseError.message:String(parseError)},timestamp:Date.now(),sessionId:'debug-session',runId:'run1',hypothesisId:'E'})}).catch(()=>{});
      // #endregion
      console.error('Failed to parse or validate Gemini JSON response:', parseError);
      console.error('Response text preview:', text.substring(0, 500));
      console.error('Raw response:', text);
      // Re-throw as SyntaxError so progressive analysis can catch it
      throw new SyntaxError(`JSON parse/validation error: ${parseError instanceof Error ? parseError.message : String(parseError)}`);
    }
  } catch (error) {
    console.error('Error analyzing messages:', error);
    // Return default structure on error instead of throwing
    return defaultStructure;
  }
}

