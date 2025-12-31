import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

// Rate limiting: Track API calls per minute
const rateLimiter = {
  calls: [] as number[],
  maxCallsPerMinute: 15,
  minDelayBetweenCalls: 2000,
  
  async waitIfNeeded(): Promise<void> {
    const now = Date.now();
    this.calls = this.calls.filter(time => now - time < 60000);
    
    if (this.calls.length >= this.maxCallsPerMinute) {
      const oldestCall = Math.min(...this.calls);
      const waitTime = 60000 - (now - oldestCall) + 100;
      if (waitTime > 0) {
        console.log(`⏳ Rate limit: waiting ${Math.round(waitTime)}ms before next API call`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }
    
    if (this.calls.length > 0) {
      const lastCall = Math.max(...this.calls);
      const timeSinceLastCall = now - lastCall;
      if (timeSinceLastCall < this.minDelayBetweenCalls) {
        const waitTime = this.minDelayBetweenCalls - timeSinceLastCall;
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }
    
    this.calls.push(Date.now());
  },
};

// Retry helper with exponential backoff
async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  let lastError: any;
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      
      if (error.message?.includes('429') || error.message?.includes('rate limit')) {
        const delay = baseDelay * Math.pow(2, attempt) * 2;
        console.log(`⏳ Rate limit hit, waiting ${delay}ms before retry ${attempt + 1}/${maxRetries}`);
        await new Promise(resolve => setTimeout(resolve, delay));
      } else if (error instanceof SyntaxError) {
        throw error;
      } else {
        if (attempt < maxRetries - 1) {
          const delay = baseDelay * Math.pow(2, attempt);
          console.log(`⏳ Retry ${attempt + 1}/${maxRetries} after ${delay}ms`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
  }
  
  throw lastError;
}

// Helper to convert snake_case to camelCase
function toCamelCase(obj: any): any {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) return obj.map(item => toCamelCase(item));
  if (typeof obj === 'object' && obj.constructor === Object) {
    const camelCaseObj: any = {};
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const camelKey = key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
        camelCaseObj[camelKey] = toCamelCase(obj[key]);
      }
    }
    return camelCaseObj;
  }
  return obj;
}

// Normalize persona response to handle AI inconsistencies
function normalizePersonaResponse(parsed: any): any {
  const normalized: any = { ...parsed };
  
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
  
  return normalized;
}

// Normalize stats response to handle AI inconsistencies
function normalizeStatsResponse(parsed: any): any {
  const normalized: any = { ...parsed };
  
  // Normalize actionPlan (sometimes comes as string)
  if (typeof normalized.actionPlan === 'string') {
    // Try to parse as JSON string, or create a default object
    try {
      normalized.actionPlan = JSON.parse(normalized.actionPlan);
    } catch {
      // If parsing fails, create a default object from the string
      normalized.actionPlan = {
        tacticalMove: normalized.actionPlan || 'Continue the conversation naturally',
        energyAdjustment: 'Maintain current energy level',
        goalProgress: 'Building connection steadily',
      };
    }
  } else if (!normalized.actionPlan || typeof normalized.actionPlan !== 'object') {
    normalized.actionPlan = {
      tacticalMove: normalized.nextMove || 'Continue the conversation naturally',
      energyAdjustment: 'Maintain current energy level',
      goalProgress: 'Building connection steadily',
    };
  }
  
  // Ensure actionPlan has required fields
  if (normalized.actionPlan && typeof normalized.actionPlan === 'object') {
    if (!normalized.actionPlan.tacticalMove) {
      normalized.actionPlan.tacticalMove = normalized.nextMove || 'Continue the conversation naturally';
    }
    if (!normalized.actionPlan.energyAdjustment) {
      normalized.actionPlan.energyAdjustment = 'Maintain current energy level';
    }
    if (!normalized.actionPlan.goalProgress) {
      normalized.actionPlan.goalProgress = 'Building connection steadily';
    }
  }
  
  // Normalize relationshipArc - handle if it comes as string instead of object
  if (normalized.relationshipArc) {
    if (typeof normalized.relationshipArc === 'string') {
      // Try to extract information from the string
      const arcStr = normalized.relationshipArc.toLowerCase();
      let trend = 'stable';
      if (arcStr.includes('deepen') || arcStr.includes('improve') || arcStr.includes('grow') || arcStr.includes('better')) {
        trend = 'deepening';
      } else if (arcStr.includes('stall') || arcStr.includes('plateau') || arcStr.includes('stuck') || arcStr.includes('decline') || arcStr.includes('worse')) {
        trend = 'stalling';
      }
      
      normalized.relationshipArc = {
        currentState: normalized.relationshipArc,
        trend: trend,
        emotionalState: 'Analyzing',
      };
    } else if (typeof normalized.relationshipArc === 'object' && normalized.relationshipArc !== null) {
      // Normalize relationshipArc.trend (ensure valid enum value)
      const validTrends = ['deepening', 'stalling', 'stable'];
      if (normalized.relationshipArc.trend && !validTrends.includes(normalized.relationshipArc.trend)) {
        const trendLower = String(normalized.relationshipArc.trend).toLowerCase();
        if (trendLower.includes('deepen') || trendLower.includes('improve') || trendLower.includes('grow') || trendLower.includes('better')) {
          normalized.relationshipArc.trend = 'deepening';
        } else if (trendLower.includes('stall') || trendLower.includes('plateau') || trendLower.includes('stuck') || trendLower.includes('decline') || trendLower.includes('worse')) {
          normalized.relationshipArc.trend = 'stalling';
        } else {
          normalized.relationshipArc.trend = 'stable';
        }
      } else if (!normalized.relationshipArc.trend) {
        normalized.relationshipArc.trend = 'stable';
      }
    }
  }
  
  return normalized;
}

// Normalize goal progress response to handle AI inconsistencies
function normalizeGoalProgressResponse(parsed: any): any {
  const normalized: any = { ...parsed };
  
  // Ensure goalProgress exists
  if (!normalized.goalProgress || typeof normalized.goalProgress !== 'object') {
    normalized.goalProgress = {};
  }
  
  // Normalize currentProgress
  if (typeof normalized.goalProgress.currentProgress !== 'number') {
    normalized.goalProgress.currentProgress = 0;
  }
  normalized.goalProgress.currentProgress = Math.max(0, Math.min(100, normalized.goalProgress.currentProgress));
  
  // Normalize progressTrend
  const validTrends = ['accelerating', 'slowing', 'stable'];
  if (!normalized.goalProgress.progressTrend || !validTrends.includes(normalized.goalProgress.progressTrend)) {
    normalized.goalProgress.progressTrend = 'stable';
  }
  
  // Normalize milestones - handle if it comes as array of strings instead of objects
  if (Array.isArray(normalized.goalProgress.milestones)) {
    normalized.goalProgress.milestones = normalized.goalProgress.milestones.map((item: any) => {
      if (typeof item === 'string') {
        return {
          milestone: item,
          achieved: false,
        };
      } else if (typeof item === 'object' && item !== null) {
        return {
          milestone: item.milestone || String(item),
          achieved: Boolean(item.achieved),
        };
      }
      return {
        milestone: 'Milestone',
        achieved: false,
      };
    });
  } else {
    normalized.goalProgress.milestones = [];
  }
  
  // Ensure progressInsights is an array
  if (!Array.isArray(normalized.progressInsights)) {
    normalized.progressInsights = normalized.progressInsights ? [String(normalized.progressInsights)] : [];
  }
  
  // Ensure nextSteps is an array
  if (!Array.isArray(normalized.nextSteps)) {
    normalized.nextSteps = normalized.nextSteps ? [String(normalized.nextSteps)] : [];
  }
  
  // Ensure obstacles is an array
  if (!Array.isArray(normalized.obstacles)) {
    normalized.obstacles = normalized.obstacles ? [String(normalized.obstacles)] : [];
  }
  
  return normalized;
}

// Normalize next move response to handle AI inconsistencies
function normalizeNextMoveResponse(parsed: any): any {
  const normalized: any = { ...parsed };
  
  // Ensure nextMove exists
  if (!normalized.nextMove || typeof normalized.nextMove !== 'object') {
    normalized.nextMove = {};
  }
  
  if (!normalized.nextMove.recommendedAction || typeof normalized.nextMove.recommendedAction !== 'string') {
    normalized.nextMove.recommendedAction = 'Continue the conversation naturally';
  }
  
  if (!normalized.nextMove.rationale || typeof normalized.nextMove.rationale !== 'string') {
    normalized.nextMove.rationale = 'Maintain current approach';
  }
  
  if (!normalized.nextMove.timing || typeof normalized.nextMove.timing !== 'string') {
    normalized.nextMove.timing = 'Anytime';
  }
  
  if (!normalized.nextMove.approach || typeof normalized.nextMove.approach !== 'string') {
    normalized.nextMove.approach = 'Be authentic and engaged';
  }
  
  if (!normalized.nextLikelyMove || typeof normalized.nextLikelyMove !== 'string') {
    normalized.nextLikelyMove = 'They will likely respond positively';
  }
  
  // Ensure strategicOptions is an array
  if (!Array.isArray(normalized.strategicOptions)) {
    normalized.strategicOptions = [];
  } else {
    normalized.strategicOptions = normalized.strategicOptions.map((item: any) => {
      if (typeof item === 'object' && item !== null) {
        // Handle pros and cons - could be string or array
        const pros = Array.isArray(item.pros) ? item.pros.join(', ') : (item.pros || '');
        const cons = Array.isArray(item.cons) ? item.cons.join(', ') : (item.cons || '');
        
        return {
          option: item.option || String(item),
          pros: typeof pros === 'string' ? pros : String(pros),
          cons: typeof cons === 'string' ? cons : String(cons),
        };
      }
      return {
        option: String(item),
        pros: '',
        cons: '',
      };
    });
  }
  
  // Ensure riskAssessment exists
  if (!normalized.riskAssessment || typeof normalized.riskAssessment !== 'object') {
    normalized.riskAssessment = {};
  }
  
  // Normalize riskLevel
  const validRiskLevels = ['low', 'medium', 'high'];
  if (!normalized.riskAssessment.riskLevel || !validRiskLevels.includes(normalized.riskAssessment.riskLevel)) {
    const riskStr = String(normalized.riskAssessment.riskLevel || 'low').toLowerCase();
    if (riskStr.includes('high') || riskStr.includes('danger') || riskStr.includes('risky')) {
      normalized.riskAssessment.riskLevel = 'high';
    } else if (riskStr.includes('medium') || riskStr.includes('moderate') || riskStr.includes('some')) {
      normalized.riskAssessment.riskLevel = 'medium';
    } else {
      normalized.riskAssessment.riskLevel = 'low';
    }
  }
  
  // Ensure potentialOutcomes is an array
  if (!Array.isArray(normalized.riskAssessment.potentialOutcomes)) {
    if (normalized.riskAssessment.potentialOutcomes) {
      normalized.riskAssessment.potentialOutcomes = [String(normalized.riskAssessment.potentialOutcomes)];
    } else {
      normalized.riskAssessment.potentialOutcomes = ['Continued positive engagement'];
    }
  }
  
  return normalized;
}

// Normalize time insights response to handle AI inconsistencies
function normalizeTimeInsightsResponse(parsed: any): any {
  const normalized: any = { ...parsed };
  
  // Ensure responseTimePattern exists
  if (!normalized.responseTimePattern || typeof normalized.responseTimePattern !== 'object') {
    normalized.responseTimePattern = {};
  }
  
  if (!normalized.responseTimePattern.averageResponseTime || typeof normalized.responseTimePattern.averageResponseTime !== 'string') {
    normalized.responseTimePattern.averageResponseTime = 'Not enough data';
  }
  
  const validTrends = ['faster', 'slower', 'stable'];
  if (!normalized.responseTimePattern.responseTimeTrend || !validTrends.includes(normalized.responseTimePattern.responseTimeTrend)) {
    normalized.responseTimePattern.responseTimeTrend = 'stable';
  }
  
  if (!normalized.responseTimePattern.typicalResponseWindow || typeof normalized.responseTimePattern.typicalResponseWindow !== 'string') {
    normalized.responseTimePattern.typicalResponseWindow = 'Various times';
  }
  
  // Ensure conversationTiming exists
  if (!normalized.conversationTiming || typeof normalized.conversationTiming !== 'object') {
    normalized.conversationTiming = {};
  }
  
  if (!normalized.conversationTiming.bestTimeToEngage || typeof normalized.conversationTiming.bestTimeToEngage !== 'string') {
    normalized.conversationTiming.bestTimeToEngage = 'Anytime';
  }
  
  const validFrequencies = ['frequent', 'moderate', 'sparse'];
  if (!normalized.conversationTiming.conversationFrequency || !validFrequencies.includes(normalized.conversationTiming.conversationFrequency)) {
    normalized.conversationTiming.conversationFrequency = 'moderate';
  }
  
  if (!normalized.conversationTiming.engagementPeak || typeof normalized.conversationTiming.engagementPeak !== 'string') {
    normalized.conversationTiming.engagementPeak = 'Evening';
  }
  
  // Ensure timingInsights is an array
  if (!Array.isArray(normalized.timingInsights)) {
    normalized.timingInsights = normalized.timingInsights ? [String(normalized.timingInsights)] : ['Timing analysis in progress'];
  }
  
  return normalized;
}

// Normalize learning response to handle AI inconsistencies
function normalizeLearningResponse(parsed: any): any {
  const normalized: any = { ...parsed };
  
  // Normalize keyLearnings - handle if it comes as array of strings instead of objects
  if (Array.isArray(normalized.keyLearnings)) {
    normalized.keyLearnings = normalized.keyLearnings.map((item: any) => {
      if (typeof item === 'string') {
        return {
          category: 'General',
          insight: item,
          confidence: 'medium' as const,
        };
      } else if (typeof item === 'object' && item !== null) {
        return {
          category: item.category || 'General',
          insight: item.insight || String(item),
          confidence: (['high', 'medium', 'low'].includes(item.confidence) ? item.confidence : 'medium') as 'high' | 'medium' | 'low',
        };
      }
      return {
        category: 'General',
        insight: 'Learning identified',
        confidence: 'medium' as const,
      };
    });
  } else {
    normalized.keyLearnings = [];
  }
  
  // Ensure personalityEvolution is a string
  if (!normalized.personalityEvolution || typeof normalized.personalityEvolution !== 'string') {
    normalized.personalityEvolution = 'Not enough data to track evolution';
  }
  
  // Ensure communicationPreferences exists
  if (!normalized.communicationPreferences || typeof normalized.communicationPreferences !== 'object') {
    normalized.communicationPreferences = {};
  }
  
  if (!normalized.communicationPreferences.preferredStyle || typeof normalized.communicationPreferences.preferredStyle !== 'string') {
    normalized.communicationPreferences.preferredStyle = 'Not yet determined';
  }
  
  if (!Array.isArray(normalized.communicationPreferences.topicsTheyEngageWith)) {
    normalized.communicationPreferences.topicsTheyEngageWith = [];
  }
  
  if (!Array.isArray(normalized.communicationPreferences.topicsTheyAvoid)) {
    normalized.communicationPreferences.topicsTheyAvoid = [];
  }
  
  // Ensure emotionalProfile exists
  if (!normalized.emotionalProfile || typeof normalized.emotionalProfile !== 'object') {
    normalized.emotionalProfile = {};
  }
  
  if (!normalized.emotionalProfile.typicalEmotionalState || typeof normalized.emotionalProfile.typicalEmotionalState !== 'string') {
    normalized.emotionalProfile.typicalEmotionalState = 'Not yet analyzed';
  }
  
  // Handle triggers - could be string or array
  if (typeof normalized.emotionalProfile.triggers === 'string') {
    normalized.emotionalProfile.triggers = [normalized.emotionalProfile.triggers];
  } else if (!Array.isArray(normalized.emotionalProfile.triggers)) {
    normalized.emotionalProfile.triggers = [];
  }
  
  if (!normalized.emotionalProfile.emotionalPatterns || typeof normalized.emotionalProfile.emotionalPatterns !== 'string') {
    normalized.emotionalProfile.emotionalPatterns = 'Not yet identified';
  }
  
  return normalized;
}

// Normalize vibe response to handle AI inconsistencies
function normalizeVibeResponse(parsed: any): any {
  const normalized: any = { ...parsed };
  
  // Ensure currentVibe exists
  if (!normalized.currentVibe || typeof normalized.currentVibe !== 'object') {
    normalized.currentVibe = {};
  }
  
  // Normalize energyLevel
  if (typeof normalized.currentVibe.energyLevel !== 'number') {
    normalized.currentVibe.energyLevel = typeof normalized.energyLevel === 'number' ? normalized.energyLevel : 50;
  }
  normalized.currentVibe.energyLevel = Math.max(0, Math.min(100, normalized.currentVibe.energyLevel));
  
  // Normalize warmthLevel
  if (typeof normalized.currentVibe.warmthLevel !== 'number') {
    normalized.currentVibe.warmthLevel = typeof normalized.warmthLevel === 'number' ? normalized.warmthLevel : 50;
  }
  normalized.currentVibe.warmthLevel = Math.max(0, Math.min(100, normalized.currentVibe.warmthLevel));
  
  if (!normalized.currentVibe.emotionalTone || typeof normalized.currentVibe.emotionalTone !== 'string') {
    normalized.currentVibe.emotionalTone = 'Neutral';
  }
  
  if (typeof normalized.currentVibe.engagementLevel !== 'number') {
    normalized.currentVibe.engagementLevel = normalized.currentVibe.energyLevel || 50;
  }
  normalized.currentVibe.engagementLevel = Math.max(0, Math.min(100, normalized.currentVibe.engagementLevel));
  
  // Normalize vibeTrend
  const validTrends = ['improving', 'declining', 'stable'];
  if (!normalized.vibeTrend || !validTrends.includes(normalized.vibeTrend)) {
    normalized.vibeTrend = 'stable';
  }
  
  // Ensure vibeInsights is an array
  if (!Array.isArray(normalized.vibeInsights)) {
    normalized.vibeInsights = normalized.vibeInsights ? [String(normalized.vibeInsights)] : ['Vibe analysis in progress'];
  }
  
  if (!normalized.vibeRecommendation || typeof normalized.vibeRecommendation !== 'string') {
    normalized.vibeRecommendation = 'Maintain current approach';
  }
  
  return normalized;
}

function getGoalContext(goal?: string): string {
  if (!goal) return '';
  
  const contexts: Record<string, string> = {
    'winning-them-over': 'IMPORTANT: The user\'s goal is romantic interest/attraction. Focus on signals of mutual interest, chemistry, and opportunities to deepen romantic connection.',
    'better-friend': 'IMPORTANT: The user\'s goal is to be a better friend. Focus on friendship dynamics, support, and maintaining healthy platonic relationships.',
    'fixing-misunderstanding': 'IMPORTANT: The user\'s goal is conflict resolution. Focus on communication breakdowns, misunderstandings, and how to repair the relationship.',
    'checking-vibes': 'IMPORTANT: The user wants to understand the overall relationship dynamic. Provide balanced, objective analysis.',
    'professional': 'IMPORTANT: The user\'s goal is professional/formal communication. Focus on respect, boundaries, and appropriate workplace dynamics.',
  };
  return contexts[goal] || '';
}

// ============================================================================
// ENGINE 1: PERSONA ENGINE
// ============================================================================

const personaSnapshotSchema = z.object({
  communicationStyle: z.string().optional(),
  emotionalPatterns: z.string().optional(),
  interests: z.array(z.string()).optional(),
  responsePatterns: z.string().optional(),
});

const personaResponseSchema = z.object({
  personalitySnapshot: personaSnapshotSchema,
});

export async function runPersonaEngine(
  messages: Array<{ text: string; sender: string }>,
  userAlias: string,
  targetAlias: string,
  goal?: string,
  snapshotContext?: string,
): Promise<{ personalitySnapshot: any }> {
  await rateLimiter.waitIfNeeded();
  
  const goalContext = getGoalContext(goal);
  const conversationText = messages
    .map((msg, idx) => `[${idx}] ${msg.sender}: ${msg.text}`)
    .join('\n');
  
  const identityContext = `\n\nIDENTITY CONTEXT:
- The USER (you/your) is: ${userAlias}
- The TARGET (they/their) is: ${targetAlias}
- When analyzing personality, focus on ${targetAlias}'s traits, patterns, and communication style`;
  
  const prompt = `You are an expert Relationship Coach analyzing personality traits.

${snapshotContext ? `CONTEXT:\n${snapshotContext}` : ''}

${goalContext}
${identityContext}

Analyze ONLY for PERSONALITY SNAPSHOT: communication style, emotional patterns, interests, response patterns.

Return ONLY: { "personalitySnapshot": {...} }

Conversation:
${conversationText}`;

  return await retryWithBackoff(async () => {
    // @ts-expect-error
    const schema = zodToJsonSchema(personaResponseSchema) as any;
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: schema.type || 'object',
          properties: schema.properties || {},
          required: schema.required || [],
        },
      },
    });
    
    const text = response.text || '';
    if (!text) {
      return { personalitySnapshot: {} };
    }
    
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new SyntaxError('No JSON block found');
      
      const parsed = JSON.parse(jsonMatch[0]);
      const camelCaseParsed = toCamelCase(parsed);
      const normalized = normalizePersonaResponse(camelCaseParsed);
      const validated = personaResponseSchema.parse(normalized);
      
      return validated;
    } catch (error) {
      console.error('Persona engine parse error:', error);
      return { personalitySnapshot: {} };
    }
  });
}

// ============================================================================
// ENGINE 2: RED-FLAG ENGINE
// ============================================================================

const redFlagSchema = z.object({
  messageId: z.string(),
  reason: z.string(),
});

const redFlagsResponseSchema = z.object({
  redFlags: z.array(redFlagSchema),
});

// ============================================================================
// ENGINE 2.5: COACHING NOTES ENGINE
// ============================================================================

const coachingNoteSchema = z.object({
  messageId: z.string(),
  insight: z.string(),
  audioScript: z.string().optional(),
});

const coachingNotesResponseSchema = z.object({
  coachingNotes: z.array(coachingNoteSchema),
});

export async function runCoachingNotesEngine(
  messages: Array<{ text: string; sender: string; id: string; signal: string | null }>,
  userAlias: string,
  targetAlias: string,
  goal?: string,
  snapshotContext?: string,
): Promise<{ coachingNotes: Array<{ messageId: string; insight: string; audioScript?: string }> }> {
  // Signal locking: Only analyze user messages without signals (coaching notes are for user's messages)
  const userMessagesToAnalyze = messages
    .map((msg, idx) => ({ ...msg, originalIndex: idx }))
    .filter(msg => msg.sender === userAlias || msg.sender === 'user')
    .filter(msg => msg.signal === null);
  
  if (userMessagesToAnalyze.length === 0) {
    return { coachingNotes: [] };
  }
  
  await rateLimiter.waitIfNeeded();
  
  const goalContext = getGoalContext(goal);
  const conversationText = userMessagesToAnalyze
    .map((msg, idx) => `[${idx}] ${msg.sender}: ${msg.text}`)
    .join('\n');
  
  const identityContext = `\n\nIDENTITY CONTEXT:
- The USER (you/your) is: ${userAlias}
- The TARGET (they/their) is: ${targetAlias}
- Analyze ${userAlias}'s messages to provide coaching insights`;
  
  const batchNote = userMessagesToAnalyze.length > 1 
    ? `\n\nCRITICAL: This is a batch of ${userMessagesToAnalyze.length} messages. Use EXACT index numbers [0], [1], [2], etc. as messageId. Store messageId as a plain number string like "0", "1", "2" (NOT "[0]" or "[1]").`
    : `\n\nCRITICAL: Use message index [0] as messageId. Store messageId as a plain number string "0" (NOT "[0]").`;
  
  const prompt = `You are an expert Relationship Coach providing actionable coaching notes for ${userAlias} in their conversation with ${targetAlias}.

${snapshotContext ? `CONTEXT:\n${snapshotContext}` : ''}

${goalContext}
${identityContext}

Analyze ${userAlias}'s messages and provide COACHING NOTES with:
- Actionable insights on how they could improve their communication
- Specific suggestions for better engagement, warmth, or connection
- Tips for advancing their goal: ${goal || 'building connection'}
- What they did well and what could be enhanced

Be SPECIFIC and ACTIONABLE. Focus on practical advice that ${userAlias} can apply immediately.

${batchNote}

Return ONLY: { "coachingNotes": [{"messageId": "0", "insight": "...", "audioScript": "..."}, ...] }

Conversation:
${conversationText}`;

  return await retryWithBackoff(async () => {
    // @ts-expect-error
    const schema = zodToJsonSchema(coachingNotesResponseSchema) as any;
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: schema.type || 'object',
          properties: schema.properties || {},
          required: schema.required || [],
        },
      },
    });
    
    const text = response.text || '';
    if (!text) {
      return { coachingNotes: [] };
    }
    
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new SyntaxError('No JSON block found');
      
      const parsed = JSON.parse(jsonMatch[0]);
      const camelCaseParsed = toCamelCase(parsed);
      const validated = coachingNotesResponseSchema.parse(camelCaseParsed);
      
      return validated;
    } catch (error) {
      console.error('Coaching notes engine parse error:', error);
      return { coachingNotes: [] };
    }
  });
}

export async function runRedFlagEngine(
  messages: Array<{ text: string; sender: string; id: string; signal: string | null }>,
  userAlias: string,
  targetAlias: string,
  goal?: string,
  snapshotContext?: string,
): Promise<{ redFlags: Array<{ messageId: string; reason: string }> }> {
  await rateLimiter.waitIfNeeded();
  
  const goalContext = getGoalContext(goal);
  const conversationText = messages
    .map((msg, idx) => `[${idx}] ${msg.sender}: ${msg.text}`)
    .join('\n');
  
  const identityContext = `\n\nIDENTITY CONTEXT:
- The USER (you/your) is: ${userAlias}
- The TARGET (they/their) is: ${targetAlias}
- Analyze red flags from ${targetAlias}'s messages to ${userAlias}`;
  
  const batchNote = messages.length > 1 
    ? `\n\nCRITICAL: This is a batch of ${messages.length} messages. Use EXACT index numbers [0], [1], [2], etc. as messageId. Store messageId as a plain number string like "0", "1", "2" (NOT "[0]" or "[1]").`
    : `\n\nCRITICAL: Use message index [0] as messageId. Store messageId as a plain number string "0" (NOT "[0]").`;
  
  const prompt = `You are an expert Relationship Coach analyzing messages for ${targetAlias}.

${snapshotContext ? `CONTEXT:\n${snapshotContext}` : ''}

${goalContext}
${identityContext}

Analyze ONLY for RED FLAGS: passive aggression, dismissiveness, avoidance, mixed signals, low effort responses, negative emoji usage.

Be SPECIFIC: Explain WHAT specific behavior/word/phrase/emoji is concerning and WHY. Reference emojis and tone.

${batchNote}

Return ONLY: { "redFlags": [{"messageId": "0", "reason": "..."}, ...] }

Conversation:
${conversationText}`;

  return await retryWithBackoff(async () => {
    // @ts-expect-error
    const schema = zodToJsonSchema(redFlagsResponseSchema) as any;
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: schema.type || 'object',
          properties: schema.properties || {},
          required: schema.required || [],
        },
      },
    });
    
    const text = response.text || '';
    if (!text) {
      return { redFlags: [] };
    }
    
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new SyntaxError('No JSON block found');
      
      const parsed = JSON.parse(jsonMatch[0]);
      const camelCaseParsed = toCamelCase(parsed);
      const validated = redFlagsResponseSchema.parse(camelCaseParsed);
      
      return validated;
    } catch (error) {
      console.error('Red-flag engine parse error:', error);
      return { redFlags: [] };
    }
  });
}

// ============================================================================
// ENGINE 3: GREEN-FLAG ENGINE
// ============================================================================

const greenFlagSchema = z.object({
  messageId: z.string(),
  reason: z.string(),
});

const greenFlagsResponseSchema = z.object({
  greenFlags: z.array(greenFlagSchema),
});

export async function runGreenFlagEngine(
  messages: Array<{ text: string; sender: string; id: string; signal: string | null }>,
  userAlias: string,
  targetAlias: string,
  goal?: string,
  snapshotContext?: string,
): Promise<{ greenFlags: Array<{ messageId: string; reason: string }> }> {
  // Signal locking: Skip messages that already have a signal
  const messagesToAnalyze = messages.filter(msg => msg.signal === null);
  
  if (messagesToAnalyze.length === 0) {
    return { greenFlags: [] };
  }
  
  await rateLimiter.waitIfNeeded();
  
  const goalContext = getGoalContext(goal);
  const conversationText = messagesToAnalyze
    .map((msg, idx) => `[${idx}] ${msg.sender}: ${msg.text}`)
    .join('\n');
  
  const identityContext = `\n\nIDENTITY CONTEXT:
- The USER (you/your) is: ${userAlias}
- The TARGET (they/their) is: ${targetAlias}
- Analyze green flags from ${targetAlias}'s messages to ${userAlias}`;
  
  const batchNote = messagesToAnalyze.length > 1 
    ? `\n\nCRITICAL: This is a batch of ${messagesToAnalyze.length} messages. Use EXACT index numbers [0], [1], [2], etc. as messageId. Store messageId as a plain number string like "0", "1", "2" (NOT "[0]" or "[1]").`
    : `\n\nCRITICAL: Use message index [0] as messageId. Store messageId as a plain number string "0" (NOT "[0]").`;
  
  const prompt = `You are an expert Relationship Coach analyzing messages for ${targetAlias}.

${snapshotContext ? `CONTEXT:\n${snapshotContext}` : ''}

${goalContext}
${identityContext}

Analyze ONLY for GREEN FLAGS: engagement, vulnerability, positive signals, reciprocity, enthusiasm, positive emoji usage.

Be SPECIFIC: Identify the EXACT positive signal including emoji usage.

${batchNote}

Return ONLY: { "greenFlags": [{"messageId": "0", "reason": "..."}, ...] }

Conversation:
${conversationText}`;

  return await retryWithBackoff(async () => {
    // @ts-expect-error
    const schema = zodToJsonSchema(greenFlagsResponseSchema) as any;
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: schema.type || 'object',
          properties: schema.properties || {},
          required: schema.required || [],
        },
      },
    });
    
    const text = response.text || '';
    if (!text) {
      return { greenFlags: [] };
    }
    
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new SyntaxError('No JSON block found');
      
      const parsed = JSON.parse(jsonMatch[0]);
      const camelCaseParsed = toCamelCase(parsed);
      const validated = greenFlagsResponseSchema.parse(camelCaseParsed);
      
      // Return validated flags (indices refer to filtered array)
      return validated;
    } catch (error) {
      console.error('Green-flag engine parse error:', error);
      return { greenFlags: [] };
    }
  });
}

// ============================================================================
// ENGINE 4: OPPORTUNITY ENGINE
// ============================================================================

const missedOpportunitySchema = z.object({
  messageId: z.string(),
  topic: z.string(),
  suggestion: z.string(),
});

const missedOpportunitiesResponseSchema = z.object({
  missedOpportunities: z.array(missedOpportunitySchema),
});

export async function runOpportunityEngine(
  messages: Array<{ text: string; sender: string; id: string; signal: string | null }>,
  userAlias: string,
  targetAlias: string,
  goal?: string,
  snapshotContext?: string,
): Promise<{ missedOpportunities: Array<{ messageId: string; topic: string; suggestion: string }> }> {
  // Signal locking: Skip messages that already have a signal
  const messagesToAnalyze = messages.filter(msg => msg.signal === null);
  
  if (messagesToAnalyze.length === 0) {
    return { missedOpportunities: [] };
  }
  
  await rateLimiter.waitIfNeeded();
  
  const goalContext = getGoalContext(goal);
  const conversationText = messagesToAnalyze
    .map((msg, idx) => `[${idx}] ${msg.sender}: ${msg.text}`)
    .join('\n');
  
  const identityContext = `\n\nIDENTITY CONTEXT:
- The USER (you/your) is: ${userAlias}
- The TARGET (they/their) is: ${targetAlias}
- Analyze missed opportunities where ${userAlias} could have asked deeper questions to ${targetAlias}`;
  
  const batchNote = messagesToAnalyze.length > 1 
    ? `\n\nCRITICAL: This is a batch of ${messagesToAnalyze.length} messages. Use EXACT index numbers [0], [1], [2], etc. as messageId. Store messageId as a plain number string like "0", "1", "2" (NOT "[0]" or "[1]").`
    : `\n\nCRITICAL: Use message index [0] as messageId. Store messageId as a plain number string "0" (NOT "[0]").`;
  
  const prompt = `You are an expert Relationship Coach analyzing messages for ${targetAlias}.

${snapshotContext ? `CONTEXT:\n${snapshotContext}` : ''}

${goalContext}
${identityContext}

Analyze ONLY for MISSED OPPORTUNITIES: where deeper questions could have been asked to advance the goal.

Be SPECIFIC: Provide the EXACT question you could have asked and WHY it would advance the goal.

${batchNote}

Return ONLY: { "missedOpportunities": [{"messageId": "0", "topic": "...", "suggestion": "..."}, ...] }

Conversation:
${conversationText}`;

  return await retryWithBackoff(async () => {
    // @ts-expect-error
    const schema = zodToJsonSchema(missedOpportunitiesResponseSchema) as any;
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: schema.type || 'object',
          properties: schema.properties || {},
          required: schema.required || [],
        },
      },
    });
    
    const text = response.text || '';
    if (!text) {
      return { missedOpportunities: [] };
    }
    
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new SyntaxError('No JSON block found');
      
      const parsed = JSON.parse(jsonMatch[0]);
      const camelCaseParsed = toCamelCase(parsed);
      const validated = missedOpportunitiesResponseSchema.parse(camelCaseParsed);
      
      // Return validated opportunities (indices refer to filtered array)
      return validated;
    } catch (error) {
      console.error('Opportunity engine parse error:', error);
      return { missedOpportunities: [] };
    }
  });
}

// ============================================================================
// ENGINE 5: STATS AND ACTION ENGINE
// ============================================================================

const statsResponseSchema = z.object({
  rapportScore: z.number().min(0).max(100),
  energyLevel: z.number().min(0).max(100),
  warmthLevel: z.number().min(0).max(100),
  actionPlan: z.object({
    tacticalMove: z.string(),
    energyAdjustment: z.string(),
    goalProgress: z.string(),
  }),
  nextMove: z.string(),
  nextLikelyMove: z.string(),
  recentSignal: z.string(),
  voiceScript: z.string(),
  relationshipArc: z.object({
    currentState: z.string(),
    trend: z.enum(['deepening', 'stalling', 'stable']),
    emotionalState: z.string(),
  }).optional(),
});

export async function runStatsAndActionEngine(
  messages: Array<{ text: string; sender: string }>,
  userAlias: string,
  targetAlias: string,
  goal?: string,
  snapshotContext?: string,
  relationshipArc?: any,
): Promise<{
  rapportScore: number;
  energyLevel: number;
  warmthLevel: number;
  actionPlan: { tacticalMove: string; energyAdjustment: string; goalProgress: string };
  nextMove: string;
  nextLikelyMove: string;
  recentSignal: string;
  voiceScript: string;
  relationshipArc?: { currentState: string; trend: 'deepening' | 'stalling' | 'stable'; emotionalState: string };
}> {
  await rateLimiter.waitIfNeeded();
  
  const goalContext = getGoalContext(goal);
  const conversationText = messages
    .map((msg, idx) => `[${idx}] ${msg.sender}: ${msg.text}`)
    .join('\n');
  
  const identityContext = `\n\nIDENTITY CONTEXT:
- The USER (you/your) is: ${userAlias}
- The TARGET (they/their) is: ${targetAlias}
- When analyzing metrics, calculate energy/warmth/rapport from ${targetAlias}'s perspective (how they are engaging with ${userAlias})
- When providing action plan, write from ${userAlias}'s perspective (what ${userAlias} should do)`;
  
  const prompt = `You are an expert Relationship Coach analyzing messages for ${targetAlias}.

${snapshotContext ? `CONTEXT:\n${snapshotContext}` : ''}

${relationshipArc ? `RELATIONSHIP ARC:\n${JSON.stringify(relationshipArc)}` : ''}

${goalContext}
${identityContext}

Analyze for METRICS and OVERALL INSIGHTS:
- Energy level (0-100): how engaged/enthusiastic ${targetAlias} is (consider emoji frequency, message length)
- Warmth level (0-100): how warm/affectionate ${targetAlias} is (consider heart emojis, affectionate language)
- Rapport score (0-100): overall connection quality between ${userAlias} and ${targetAlias}
- Relationship arc: current state, trend (deepening/stalling/stable), emotional state
- Action plan: tactical move for ${userAlias}, energy adjustment, goal progress
- Predictions: next move for ${userAlias}, next likely move from ${targetAlias}, recent signal, voice script

Return ONLY the metrics object with: rapportScore, energyLevel, warmthLevel, actionPlan, nextMove, nextLikelyMove, recentSignal, voiceScript, relationshipArc (optional)

Conversation:
${conversationText}`;

  return await retryWithBackoff(async () => {
    // @ts-expect-error
    const schema = zodToJsonSchema(statsResponseSchema) as any;
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: schema.type || 'object',
          properties: schema.properties || {},
          required: schema.required || [],
        },
      },
    });
    
    const text = response.text || '';
    if (!text) {
      return {
        rapportScore: 50,
        energyLevel: 50,
        warmthLevel: 50,
        actionPlan: {
          tacticalMove: 'Continue the conversation naturally',
          energyAdjustment: 'Maintain current energy level',
          goalProgress: 'Building connection steadily',
        },
        nextMove: 'Continue the conversation naturally',
        nextLikelyMove: 'They will likely respond positively',
        recentSignal: 'Building connection',
        voiceScript: 'Continue building your connection naturally',
      };
    }
    
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new SyntaxError('No JSON block found');
      
      const parsed = JSON.parse(jsonMatch[0]);
      const camelCaseParsed = toCamelCase(parsed);
      const normalized = normalizeStatsResponse(camelCaseParsed);
      const validated = statsResponseSchema.parse(normalized);
      
      return validated;
    } catch (error) {
      console.error('Stats engine parse error:', error);
      return {
        rapportScore: 50,
        energyLevel: 50,
        warmthLevel: 50,
        actionPlan: {
          tacticalMove: 'Continue the conversation naturally',
          energyAdjustment: 'Maintain current energy level',
          goalProgress: 'Building connection steadily',
        },
        nextMove: 'Continue the conversation naturally',
        nextLikelyMove: 'They will likely respond positively',
        recentSignal: 'Building connection',
        voiceScript: 'Continue building your connection naturally',
      };
    }
  });
}

// ============================================================================
// ENGINE 6: AUDIO BRIEFING ENGINE
// ============================================================================

export async function runAudioBriefingEngine(
  personaName: string,
  enrichedAnalysis: any,
  taggedMessages: any[],
): Promise<string> {
  await rateLimiter.waitIfNeeded();
  
  const redFlags = taggedMessages.filter((t: any) => t.tagType === 'red-flag').map((t: any) => t.insight).filter(Boolean);
  const greenFlags = taggedMessages.filter((t: any) => t.tagType === 'green-flag').map((t: any) => t.insight).filter(Boolean);
  const opportunities = taggedMessages.filter((t: any) => t.tagType === 'opportunity').map((t: any) => t.insight).filter(Boolean);
  const coachingNotes = taggedMessages.filter((t: any) => t.tagType === 'coaching-note').map((t: any) => t.insight).filter(Boolean);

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

  return await retryWithBackoff(async () => {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    let script = (response.text || '').trim();
    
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
  });
}

// ============================================================================
// ENGINE 7: TIME INSIGHTS ENGINE
// ============================================================================

const timeInsightsResponseSchema = z.object({
  responseTimePattern: z.object({
    averageResponseTime: z.string().describe('Average time between messages (e.g., "2 hours", "30 minutes")'),
    responseTimeTrend: z.enum(['faster', 'slower', 'stable']).describe('Trend in response times'),
    typicalResponseWindow: z.string().describe('Typical time window when they respond (e.g., "Evening 6-9pm")'),
  }),
  conversationTiming: z.object({
    bestTimeToEngage: z.string().describe('Best time of day to engage based on their patterns'),
    conversationFrequency: z.enum(['frequent', 'moderate', 'sparse']).describe('How often conversations happen'),
    engagementPeak: z.string().describe('Time when they seem most engaged'),
  }),
  timingInsights: z.array(z.string()).describe('Key insights about timing patterns'),
});

export async function runTimeInsightsEngine(
  messages: Array<{ text: string; sender: string; createdAt?: Date }>,
  userAlias: string,
  targetAlias: string,
): Promise<{
  responseTimePattern: {
    averageResponseTime: string;
    responseTimeTrend: 'faster' | 'slower' | 'stable';
    typicalResponseWindow: string;
  };
  conversationTiming: {
    bestTimeToEngage: string;
    conversationFrequency: 'frequent' | 'moderate' | 'sparse';
    engagementPeak: string;
  };
  timingInsights: string[];
}> {
  await rateLimiter.waitIfNeeded();
  
  // Calculate actual response times from message timestamps if available
  let timingData = '';
  if (messages.length > 1 && messages[0].createdAt) {
    const timingAnalysis = messages
      .map((msg, idx) => {
        if (idx === 0) return null;
        const prevMsg = messages[idx - 1];
        if (prevMsg.createdAt && msg.createdAt) {
          const timeDiff = new Date(msg.createdAt).getTime() - new Date(prevMsg.createdAt).getTime();
          const hours = Math.round(timeDiff / (1000 * 60 * 60) * 10) / 10;
          return `[${idx}] ${msg.sender} responded ${hours}h after ${prevMsg.sender}`;
        }
        return null;
      })
      .filter(Boolean)
      .join('\n');
    timingData = `\n\nTIMING DATA:\n${timingAnalysis}`;
  }
  
  const conversationText = messages
    .map((msg, idx) => `[${idx}] ${msg.sender}: ${msg.text}`)
    .join('\n');
  
  const prompt = `You are analyzing conversation timing patterns for ${targetAlias}.

${timingData}

Analyze the conversation for TIMING INSIGHTS:
- Response time patterns: How quickly does ${targetAlias} typically respond? Is it getting faster or slower?
- Conversation timing: When do conversations happen? What time of day?
- Best engagement windows: When is ${targetAlias} most responsive and engaged?
- Frequency patterns: How often do conversations occur?

Return ONLY: { "responseTimePattern": {...}, "conversationTiming": {...}, "timingInsights": [...] }

Conversation:
${conversationText}`;

  return await retryWithBackoff(async () => {
    // @ts-expect-error
    const schema = zodToJsonSchema(timeInsightsResponseSchema) as any;
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: schema.type || 'object',
          properties: schema.properties || {},
          required: schema.required || [],
        },
      },
    });
    
    const text = response.text || '';
    if (!text) {
      return {
        responseTimePattern: {
          averageResponseTime: 'Not enough data',
          responseTimeTrend: 'stable',
          typicalResponseWindow: 'Various times',
        },
        conversationTiming: {
          bestTimeToEngage: 'Anytime',
          conversationFrequency: 'moderate',
          engagementPeak: 'Evening',
        },
        timingInsights: ['Insufficient data for timing analysis'],
      };
    }
    
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new SyntaxError('No JSON block found');
      
      const parsed = JSON.parse(jsonMatch[0]);
      const camelCaseParsed = toCamelCase(parsed);
      const normalized = normalizeTimeInsightsResponse(camelCaseParsed);
      const validated = timeInsightsResponseSchema.parse(normalized);
      
      return validated;
    } catch (error) {
      console.error('Time insights engine parse error:', error);
      return {
        responseTimePattern: {
          averageResponseTime: 'Not enough data',
          responseTimeTrend: 'stable',
          typicalResponseWindow: 'Various times',
        },
        conversationTiming: {
          bestTimeToEngage: 'Anytime',
          conversationFrequency: 'moderate',
          engagementPeak: 'Evening',
        },
        timingInsights: ['Timing analysis unavailable'],
      };
    }
  });
}

// ============================================================================
// ENGINE 8: LEARNING ENGINE
// ============================================================================

const learningResponseSchema = z.object({
  keyLearnings: z.array(z.object({
    category: z.string().describe('Category of learning (e.g., "Communication Style", "Emotional Patterns")'),
    insight: z.string().describe('What we learned'),
    confidence: z.enum(['high', 'medium', 'low']).describe('Confidence level in this learning'),
  })).describe('Key things we have learned about the person'),
  personalityEvolution: z.string().describe('How their personality/behavior has evolved over time'),
  communicationPreferences: z.object({
    preferredStyle: z.string().describe('How they prefer to communicate'),
    topicsTheyEngageWith: z.array(z.string()).describe('Topics that get them talking'),
    topicsTheyAvoid: z.array(z.string()).describe('Topics they tend to avoid'),
  }),
  emotionalProfile: z.object({
    typicalEmotionalState: z.string().describe('Their typical emotional state'),
    triggers: z.array(z.string()).describe('What triggers positive/negative responses'),
    emotionalPatterns: z.string().describe('Patterns in their emotional responses'),
  }),
});

export async function runLearningEngine(
  messages: Array<{ text: string; sender: string }>,
  userAlias: string,
  targetAlias: string,
  personaGoal?: string,
  personalitySnapshot?: any,
): Promise<{
  keyLearnings: Array<{ category: string; insight: string; confidence: 'high' | 'medium' | 'low' }>;
  personalityEvolution: string;
  communicationPreferences: {
    preferredStyle: string;
    topicsTheyEngageWith: string[];
    topicsTheyAvoid: string[];
  };
  emotionalProfile: {
    typicalEmotionalState: string;
    triggers: string[];
    emotionalPatterns: string;
  };
}> {
  await rateLimiter.waitIfNeeded();
  
  const conversationText = messages
    .map((msg, idx) => `[${idx}] ${msg.sender}: ${msg.text}`)
    .join('\n');
  
  const goalContext = getGoalContext(personaGoal);
  const personalityContext = personalitySnapshot 
    ? `\n\nEXISTING PERSONALITY SNAPSHOT:\n${JSON.stringify(personalitySnapshot, null, 2)}`
    : '';
  
  const prompt = `You are analyzing what we have learned about ${targetAlias} from conversations with ${userAlias}.

${goalContext}
${personalityContext}

Analyze the conversation to identify KEY LEARNINGS:
- What have we learned about ${targetAlias}'s personality, communication style, and preferences?
- How has their behavior/personality evolved over time in these conversations?
- What topics do they engage with most? What do they avoid?
- What are their emotional patterns and triggers?
- What communication style do they prefer?

Focus on actionable insights that help ${userAlias} understand ${targetAlias} better.

Return ONLY: { "keyLearnings": [...], "personalityEvolution": "...", "communicationPreferences": {...}, "emotionalProfile": {...} }

Conversation:
${conversationText}`;

  return await retryWithBackoff(async () => {
    // @ts-expect-error
    const schema = zodToJsonSchema(learningResponseSchema) as any;
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: schema.type || 'object',
          properties: schema.properties || {},
          required: schema.required || [],
        },
      },
    });
    
    const text = response.text || '';
    if (!text) {
      return {
        keyLearnings: [],
        personalityEvolution: 'Not enough data to track evolution',
        communicationPreferences: {
          preferredStyle: 'Not yet determined',
          topicsTheyEngageWith: [],
          topicsTheyAvoid: [],
        },
        emotionalProfile: {
          typicalEmotionalState: 'Not yet analyzed',
          triggers: [],
          emotionalPatterns: 'Not yet identified',
        },
      };
    }
    
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new SyntaxError('No JSON block found');
      
      const parsed = JSON.parse(jsonMatch[0]);
      const camelCaseParsed = toCamelCase(parsed);
      const normalized = normalizeLearningResponse(camelCaseParsed);
      const validated = learningResponseSchema.parse(normalized);
      
      return validated;
    } catch (error) {
      console.error('Learning engine parse error:', error);
      return {
        keyLearnings: [],
        personalityEvolution: 'Not enough data to track evolution',
        communicationPreferences: {
          preferredStyle: 'Not yet determined',
          topicsTheyEngageWith: [],
          topicsTheyAvoid: [],
        },
        emotionalProfile: {
          typicalEmotionalState: 'Not yet analyzed',
          triggers: [],
          emotionalPatterns: 'Not yet identified',
        },
      };
    }
  });
}

// ============================================================================
// ENGINE 9: VIBE ENGINE
// ============================================================================

const vibeResponseSchema = z.object({
  currentVibe: z.object({
    energyLevel: z.number().min(0).max(100).describe('Current energy level (0-100)'),
    warmthLevel: z.number().min(0).max(100).describe('Current warmth level (0-100)'),
    emotionalTone: z.string().describe('Current emotional tone (e.g., "playful", "serious", "warm")'),
    engagementLevel: z.number().min(0).max(100).describe('How engaged they are (0-100)'),
  }),
  vibeTrend: z.enum(['improving', 'declining', 'stable']).describe('Trend in vibe over recent messages'),
  vibeInsights: z.array(z.string()).describe('Key insights about the current vibe'),
  vibeRecommendation: z.string().describe('Recommendation for matching/adjusting to their vibe'),
});

export async function runVibeEngine(
  messages: Array<{ text: string; sender: string }>,
  userAlias: string,
  targetAlias: string,
  personaGoal?: string,
): Promise<{
  currentVibe: {
    energyLevel: number;
    warmthLevel: number;
    emotionalTone: string;
    engagementLevel: number;
  };
  vibeTrend: 'improving' | 'declining' | 'stable';
  vibeInsights: string[];
  vibeRecommendation: string;
}> {
  await rateLimiter.waitIfNeeded();
  
  const conversationText = messages
    .map((msg, idx) => `[${idx}] ${msg.sender}: ${msg.text}`)
    .join('\n');
  
  const goalContext = getGoalContext(personaGoal);
  
  const prompt = `You are analyzing the current VIBE of the conversation with ${targetAlias}.

${goalContext}

Analyze the VIBE:
- Current energy level: How energetic/enthusiastic is ${targetAlias}? (0-100)
- Current warmth level: How warm/affectionate is ${targetAlias}? (0-100)
- Emotional tone: What's the emotional tone of their messages?
- Engagement level: How engaged are they in the conversation? (0-100)
- Vibe trend: Is the vibe improving, declining, or stable?
- Vibe insights: What patterns do you notice?
- Recommendation: How should ${userAlias} match or adjust to their vibe?

Return ONLY: { "currentVibe": {...}, "vibeTrend": "...", "vibeInsights": [...], "vibeRecommendation": "..." }

Conversation:
${conversationText}`;

  return await retryWithBackoff(async () => {
    // @ts-expect-error
    const schema = zodToJsonSchema(vibeResponseSchema) as any;
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: schema.type || 'object',
          properties: schema.properties || {},
          required: schema.required || [],
        },
      },
    });
    
    const text = response.text || '';
    if (!text) {
      return {
        currentVibe: {
          energyLevel: 50,
          warmthLevel: 50,
          emotionalTone: 'Neutral',
          engagementLevel: 50,
        },
        vibeTrend: 'stable',
        vibeInsights: ['Insufficient data for vibe analysis'],
        vibeRecommendation: 'Maintain current approach',
      };
    }
    
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new SyntaxError('No JSON block found');
      
      const parsed = JSON.parse(jsonMatch[0]);
      const camelCaseParsed = toCamelCase(parsed);
      const normalized = normalizeVibeResponse(camelCaseParsed);
      const validated = vibeResponseSchema.parse(normalized);
      
      return validated;
    } catch (error) {
      console.error('Vibe engine parse error:', error);
      return {
        currentVibe: {
          energyLevel: 50,
          warmthLevel: 50,
          emotionalTone: 'Neutral',
          engagementLevel: 50,
        },
        vibeTrend: 'stable',
        vibeInsights: ['Vibe analysis unavailable'],
        vibeRecommendation: 'Maintain current approach',
      };
    }
  });
}

// ============================================================================
// ENGINE 10: GOAL PROGRESS ENGINE
// ============================================================================

const goalProgressResponseSchema = z.object({
  goalProgress: z.object({
    currentProgress: z.number().min(0).max(100).describe('Current progress toward goal (0-100)'),
    progressTrend: z.enum(['accelerating', 'slowing', 'stable']).describe('Trend in progress'),
    milestones: z.array(z.object({
      milestone: z.string().describe('Milestone description'),
      achieved: z.boolean().describe('Whether this milestone has been achieved'),
    })).describe('Key milestones toward the goal'),
  }),
  progressInsights: z.array(z.string()).describe('Insights about progress toward the goal'),
  nextSteps: z.array(z.string()).describe('Recommended next steps to advance the goal'),
  obstacles: z.array(z.string()).describe('Obstacles or challenges to goal progress'),
});

export async function runGoalProgressEngine(
  messages: Array<{ text: string; sender: string }>,
  userAlias: string,
  targetAlias: string,
  personaGoal?: string,
  relationshipArc?: any,
): Promise<{
  goalProgress: {
    currentProgress: number;
    progressTrend: 'accelerating' | 'slowing' | 'stable';
    milestones: Array<{ milestone: string; achieved: boolean }>;
  };
  progressInsights: string[];
  nextSteps: string[];
  obstacles: string[];
}> {
  await rateLimiter.waitIfNeeded();
  
  if (!personaGoal) {
    return {
      goalProgress: {
        currentProgress: 0,
        progressTrend: 'stable',
        milestones: [],
      },
      progressInsights: ['No goal set for progress tracking'],
      nextSteps: [],
      obstacles: [],
    };
  }
  
  const conversationText = messages
    .map((msg, idx) => `[${idx}] ${msg.sender}: ${msg.text}`)
    .join('\n');
  
  const goalContext = getGoalContext(personaGoal);
  const relationshipContext = relationshipArc 
    ? `\n\nRELATIONSHIP ARC:\n${JSON.stringify(relationshipArc)}`
    : '';
  
  const prompt = `You are tracking progress toward the goal: "${personaGoal}" for ${userAlias} with ${targetAlias}.

${goalContext}
${relationshipContext}

Analyze GOAL PROGRESS:
- Current progress: How much progress has been made toward the goal? (0-100%)
- Progress trend: Is progress accelerating, slowing, or stable?
- Milestones: What are the key milestones toward this goal? Which have been achieved?
- Progress insights: What patterns do you see in progress?
- Next steps: What should ${userAlias} do next to advance the goal?
- Obstacles: What obstacles or challenges are preventing progress?

Return ONLY: { "goalProgress": {...}, "progressInsights": [...], "nextSteps": [...], "obstacles": [...] }

Conversation:
${conversationText}`;

  return await retryWithBackoff(async () => {
    // @ts-expect-error
    const schema = zodToJsonSchema(goalProgressResponseSchema) as any;
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: schema.type || 'object',
          properties: schema.properties || {},
          required: schema.required || [],
        },
      },
    });
    
    const text = response.text || '';
    if (!text) {
      return {
        goalProgress: {
          currentProgress: 0,
          progressTrend: 'stable',
          milestones: [],
        },
        progressInsights: ['Insufficient data for progress analysis'],
        nextSteps: [],
        obstacles: [],
      };
    }
    
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new SyntaxError('No JSON block found');
      
      const parsed = JSON.parse(jsonMatch[0]);
      const camelCaseParsed = toCamelCase(parsed);
      const normalized = normalizeGoalProgressResponse(camelCaseParsed);
      const validated = goalProgressResponseSchema.parse(normalized);
      
      return validated;
    } catch (error) {
      console.error('Goal progress engine parse error:', error);
      return {
        goalProgress: {
          currentProgress: 0,
          progressTrend: 'stable',
          milestones: [],
        },
        progressInsights: ['Progress analysis unavailable'],
        nextSteps: [],
        obstacles: [],
      };
    }
  });
}

// ============================================================================
// ENGINE 11: NEXT MOVE ENGINE
// ============================================================================

const nextMoveResponseSchema = z.object({
  nextMove: z.object({
    recommendedAction: z.string().describe('Recommended next action for the user'),
    rationale: z.string().describe('Why this move is recommended'),
    timing: z.string().describe('When to make this move'),
    approach: z.string().describe('How to approach this move'),
  }),
  nextLikelyMove: z.string().describe('What the target is likely to do next'),
  strategicOptions: z.array(z.object({
    option: z.string().describe('Alternative strategic option'),
    pros: z.string().describe('Pros of this option'),
    cons: z.string().describe('Cons of this option'),
  })).describe('Alternative strategic options'),
  riskAssessment: z.object({
    riskLevel: z.enum(['low', 'medium', 'high']).describe('Risk level of recommended move'),
    potentialOutcomes: z.array(z.string()).describe('Potential outcomes'),
  }),
});

export async function runNextMoveEngine(
  messages: Array<{ text: string; sender: string }>,
  userAlias: string,
  targetAlias: string,
  personaGoal?: string,
  enrichedContext?: {
    vibe?: any;
    goalProgress?: any;
    learning?: any;
    timeInsights?: any;
    relationshipArc?: any;
  },
): Promise<{
  nextMove: {
    recommendedAction: string;
    rationale: string;
    timing: string;
    approach: string;
  };
  nextLikelyMove: string;
  strategicOptions: Array<{ option: string; pros: string; cons: string }>;
  riskAssessment: {
    riskLevel: 'low' | 'medium' | 'high';
    potentialOutcomes: string[];
  };
}> {
  await rateLimiter.waitIfNeeded();
  
  const conversationText = messages
    .map((msg, idx) => `[${idx}] ${msg.sender}: ${msg.text}`)
    .join('\n');
  
  const goalContext = getGoalContext(personaGoal);
  const contextSummary = enrichedContext
    ? `\n\nENRICHED CONTEXT:
- Current Vibe: ${JSON.stringify(enrichedContext.vibe || {})}
- Goal Progress: ${JSON.stringify(enrichedContext.goalProgress || {})}
- Key Learnings: ${JSON.stringify(enrichedContext.learning || {})}
- Time Insights: ${JSON.stringify(enrichedContext.timeInsights || {})}
- Relationship Arc: ${JSON.stringify(enrichedContext.relationshipArc || {})}`
    : '';
  
  const prompt = `You are a strategic relationship coach recommending the NEXT MOVE for ${userAlias} with ${targetAlias}.

${goalContext}
${contextSummary}

Analyze and recommend NEXT MOVE:
- Recommended action: What should ${userAlias} do next?
- Rationale: Why is this the best move right now?
- Timing: When should they make this move?
- Approach: How should they approach it?
- Next likely move: What is ${targetAlias} likely to do next?
- Strategic options: What are alternative approaches?
- Risk assessment: What are the risks and potential outcomes?

Consider all context: current vibe, goal progress, learnings about ${targetAlias}, timing patterns, and relationship arc.

Return ONLY: { "nextMove": {...}, "nextLikelyMove": "...", "strategicOptions": [...], "riskAssessment": {...} }

Conversation:
${conversationText}`;

  return await retryWithBackoff(async () => {
    // @ts-expect-error
    const schema = zodToJsonSchema(nextMoveResponseSchema) as any;
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: schema.type || 'object',
          properties: schema.properties || {},
          required: schema.required || [],
        },
      },
    });
    
    const text = response.text || '';
    if (!text) {
      return {
        nextMove: {
          recommendedAction: 'Continue the conversation naturally',
          rationale: 'Maintain current approach',
          timing: 'Anytime',
          approach: 'Be authentic and engaged',
        },
        nextLikelyMove: 'They will likely respond positively',
        strategicOptions: [],
        riskAssessment: {
          riskLevel: 'low',
          potentialOutcomes: ['Continued positive engagement'],
        },
      };
    }
    
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new SyntaxError('No JSON block found');
      
      const parsed = JSON.parse(jsonMatch[0]);
      const camelCaseParsed = toCamelCase(parsed);
      const normalized = normalizeNextMoveResponse(camelCaseParsed);
      const validated = nextMoveResponseSchema.parse(normalized);
      
      return validated;
    } catch (error) {
      console.error('Next move engine parse error:', error);
      return {
        nextMove: {
          recommendedAction: 'Continue the conversation naturally',
          rationale: 'Maintain current approach',
          timing: 'Anytime',
          approach: 'Be authentic and engaged',
        },
        nextLikelyMove: 'They will likely respond positively',
        strategicOptions: [],
        riskAssessment: {
          riskLevel: 'low',
          potentialOutcomes: ['Continued positive engagement'],
        },
      };
    }
  });
}

