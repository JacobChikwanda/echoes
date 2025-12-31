import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({});

function getGoalContext(goal: string): string {
  const contexts: Record<string, string> = {
    'winning-them-over': 'IMPORTANT: The user\'s goal is romantic interest/attraction. Focus on signals of mutual interest, chemistry, and opportunities to deepen romantic connection. Avoid platonic advice.',
    'better-friend': 'IMPORTANT: The user\'s goal is to be a better friend. Focus on friendship dynamics, support, and maintaining healthy platonic relationships. Avoid romantic advice.',
    'fixing-misunderstanding': 'IMPORTANT: The user\'s goal is conflict resolution. Focus on communication breakdowns, misunderstandings, and how to repair the relationship. Provide constructive, empathetic advice.',
    'checking-vibes': 'IMPORTANT: The user wants to understand the overall relationship dynamic. Provide balanced, objective analysis of both positive and concerning signals.',
    'professional': 'IMPORTANT: The user\'s goal is professional/formal communication. Focus on respect, boundaries, and appropriate workplace dynamics. Avoid personal/romantic advice.',
  };
  return contexts[goal] || '';
}

export async function POST(request: NextRequest) {
  try {
    const { messages, participantA, participantB, goal } = await request.json();

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: 'Invalid messages data' },
        { status: 400 }
      );
    }

    // Prepare conversation context
    const conversationText = messages
      .slice(-20) // Last 20 messages for context
      .map((msg: any) => `${msg.sender}: ${msg.text}`)
      .join('\n');

    // Goal-specific context
    const goalContext = goal ? getGoalContext(goal) : '';
    
    const prompt = `Analyze this WhatsApp conversation between ${participantA} and ${participantB}.
${goalContext}
Conversation:
${conversationText}

Provide a JSON response with:
1. "vibe": A short 2-3 word description of the conversation style (e.g., "Casual & Late-night", "Professional & Daytime", "Intimate & Deep")
2. "insight": A one-sentence summary of the relationship dynamic (e.g., "Conversation shows mutual respect with balanced give-and-take.")

Return ONLY valid JSON, no markdown, no code blocks.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    const text = response.text;

    // Parse JSON response
    let parsed;
    try {
      // Remove markdown code blocks if present
      if (!text) {
        throw new Error('Empty response text');
      }
      const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      parsed = JSON.parse(cleaned);
    } catch (e) {
      // Fallback parsing
      if (!text) {
        parsed = {
          vibe: 'Casual & Friendly',
          insight: 'Ready to start decoding this relationship.',
        };
      } else {
        const vibeMatch = text.match(/"vibe":\s*"([^"]+)"/);
        const insightMatch = text.match(/"insight":\s*"([^"]+)"/);
        parsed = {
          vibe: vibeMatch ? vibeMatch[1] : 'Casual & Friendly',
          insight: insightMatch ? insightMatch[1] : 'Ready to start decoding this relationship.',
        };
      }
    }

    return NextResponse.json({
      vibe: parsed.vibe || 'Casual & Friendly',
      insight: parsed.insight || 'Ready to start decoding this relationship.',
    });
  } catch (error: any) {
    console.error('Error generating insight:', error);
    return NextResponse.json(
      {
        vibe: 'Casual & Friendly',
        insight: 'Ready to start decoding this relationship.',
      },
      { status: 200 } // Return defaults instead of error
    );
  }
}

