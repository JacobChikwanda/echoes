import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { GoogleGenAI } from '@google/genai';
import { ExtractedMessage } from '@/lib/types/ocr';
import { safeParseJSON, validateAndNormalizeMessages } from '@/lib/json-parser-utils';

const ai = new GoogleGenAI({});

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

    const formData = await request.formData();
    const files = formData.getAll('screenshots') as File[];

    if (!files || files.length === 0) {
      return NextResponse.json(
        { error: 'No screenshots provided' },
        { status: 400 }
      );
    }

    if (files.length > 5) {
      return NextResponse.json(
        { error: 'Maximum 5 screenshots allowed' },
        { status: 400 }
      );
    }

    const allMessages: ExtractedMessage[] = [];
    let globalOrder = 1;

    // Process each screenshot in order
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      
      if (!file.type.startsWith('image/')) {
        continue;
      }

      // Convert file to base64 for Gemini Vision
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const base64Image = buffer.toString('base64');
      const mimeType = file.type;

      // Use Gemini Vision API to extract messages
      const prompt = `Extract all WhatsApp messages from this screenshot in EXACT order (top to bottom, left to right).

CRITICAL RULES:
1. User messages appear on the RIGHT side (green bubbles) - mark as "user"
2. Other person's messages appear on the LEFT side (gray/white bubbles) - mark as "other"
3. Extract message text exactly as shown
4. If you see stickers, emojis, or images, mark them appropriately:
   - Stickers: Use text "[Sticker]" 
   - Images: Use text "[Image]"
   - Emojis: Keep them as-is
5. Preserve the EXACT order messages appear (top to bottom)
6. Include approximate position/order within this screenshot

Return ONLY a valid JSON array with this exact format:
[
  {"sender": "user", "text": "message text", "order": 1, "isSticker": false, "isImage": false},
  {"sender": "other", "text": "message text", "order": 2, "isSticker": false, "isImage": false},
  {"sender": "user", "text": "[Sticker]", "order": 3, "isSticker": true, "isImage": false}
]

Only return the JSON array, no markdown, no code blocks, no explanations.`;

      try {
        // Use Gemini Vision API - format: array of parts with text and inlineData
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType,
                    data: base64Image,
                  },
                },
              ],
            },
          ],
        });

        const text = response.text.trim();
        
        // Use robust JSON parsing with fallback
        const parsedMessages = safeParseJSON<ExtractedMessage[]>(text, []);
        
        if (!parsedMessages || parsedMessages.length === 0) {
          console.warn(`No messages extracted from screenshot ${i + 1}`);
          continue; // Skip this screenshot but continue with others
        }

        // Validate and normalize messages
        const validatedMessages = validateAndNormalizeMessages(parsedMessages);

        // Add messages with global ordering
        const orderedMessages = validatedMessages.map((msg) => ({
          ...msg,
          order: globalOrder++,
        }));

        allMessages.push(...orderedMessages);
      } catch (error) {
        console.error(`Error processing screenshot ${i + 1}:`, error);
        // Continue with next screenshot even if one fails
      }
    }

    // Sort by order to ensure correct sequence
    allMessages.sort((a, b) => a.order - b.order);

    return NextResponse.json({
      success: true,
      messages: allMessages,
      count: allMessages.length,
    });
  } catch (error: any) {
    console.error('Error extracting messages from screenshots:', error);
    return NextResponse.json(
      { error: 'Failed to extract messages', details: error.message },
      { status: 500 }
    );
  }
}

