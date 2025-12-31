import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { generateVoiceInsight } from '@/lib/elevenlabs';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (!user || authError) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const body = await request.json();
    const { text } = body as { text: string };

    if (!text) {
      return NextResponse.json(
        { error: 'Text is required' },
        { status: 400 }
      );
    }

    const audioDataUrl = await generateVoiceInsight(text);

    return NextResponse.json({ audioUrl: audioDataUrl });
  } catch (error: any) {
    console.error('Error generating voice insight:', error);
    return NextResponse.json(
      { error: 'Failed to generate voice insight' },
      { status: 500 }
    );
  }
}

