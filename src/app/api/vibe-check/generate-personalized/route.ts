import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/lib/prisma';
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({});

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

    // Get user's personas and their latest messages
    const personas = await prisma.targetPersona.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        name: true,
        goal: true,
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            text: true,
            sender: true,
          },
        },
        analysisHistory: {
          orderBy: { timestamp: 'desc' },
          take: 1,
          select: {
            personalitySnapshot: true,
            currentVibe: true,
          },
        },
      },
    });

    if (personas.length === 0) {
      return NextResponse.json({ scenarios: [] });
    }

    // Build context from user's chats
    const chatContext = personas.map((persona) => {
      const recentMessages = persona.messages.slice(0, 5).map((m) => `${m.sender}: ${m.text}`).join('\n');
      const snapshot = persona.analysisHistory[0]?.personalitySnapshot || {};
      return {
        name: persona.name,
        goal: persona.goal,
        recentMessages,
        personality: snapshot,
        vibe: persona.analysisHistory[0]?.currentVibe || 'Building connection',
      };
    }).filter((p) => p.recentMessages.length > 0);

    if (chatContext.length === 0) {
      return NextResponse.json({ scenarios: [] });
    }

    // Generate personalized scenarios based on chat patterns
    const prompt = `Based on the user's chat history and relationship patterns, generate 2-3 personalized scenario questions that would help them understand their communication style better.

User's Connections:
${chatContext.map((c) => `- ${c.name} (Goal: ${c.goal}, Vibe: ${c.vibe})
  Recent messages: ${c.recentMessages.substring(0, 200)}...`).join('\n')}

Generate scenarios that:
1. Are relevant to their actual communication patterns
2. Help them reflect on their relationship dynamics
3. Are different from generic scenarios
4. Are specific to their situation

Return a JSON array of scenarios, each with:
- id: unique identifier (e.g., "personalized-1")
- question: the scenario question
- options: array of 2-3 options, each with { id, text, value } where value is 'secure', 'anxious', or 'avoidant'

Example format:
[
  {
    "id": "personalized-1",
    "question": "Based on your chats with [Name], when they take longer to reply, you tend to...",
    "options": [
      { "id": "a", "text": "Wait patiently and trust they'll respond", "value": "secure" },
      { "id": "b", "text": "Feel anxious and send a follow-up", "value": "anxious" },
      { "id": "c", "text": "Move on and focus on other things", "value": "avoidant" }
    ]
  }
]

Return ONLY valid JSON array, no markdown, no code blocks.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    const text = response.text;
    
    // Parse JSON response
    let scenarios;
    try {
      const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      scenarios = JSON.parse(cleaned);
      
      // Validate and format scenarios
      if (!Array.isArray(scenarios)) {
        scenarios = [];
      }
      
      // Add source marker
      scenarios = scenarios.map((s: any) => ({
        ...s,
        source: 'personalized' as const,
      }));
    } catch (e) {
      console.error('Error parsing personalized scenarios:', e);
      scenarios = [];
    }

    return NextResponse.json({ scenarios });
  } catch (error: any) {
    console.error('Error generating personalized scenarios:', error);
    return NextResponse.json(
      { error: 'Failed to generate personalized scenarios', scenarios: [] },
      { status: 500 }
    );
  }
}

