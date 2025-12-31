import { NextRequest, NextResponse } from 'next/server';
import { parseChatWithAI } from '@/lib/ai-chat-parser';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { rawText, connectionName } = body as {
      rawText: string;
      connectionName?: string;
    };

    if (!rawText || typeof rawText !== 'string') {
      return NextResponse.json(
        { error: 'rawText is required and must be a string' },
        { status: 400 }
      );
    }

    // Parse with AI
    const parsed = await parseChatWithAI(rawText, connectionName);

    return NextResponse.json({
      success: true,
      data: parsed,
    });
  } catch (error: any) {
    console.error('Error parsing chat:', error);
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to parse chat',
      },
      { status: 500 }
    );
  }
}

