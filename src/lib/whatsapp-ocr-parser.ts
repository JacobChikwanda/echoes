import { ExtractedMessage } from './types/ocr';

/**
 * Parse OCR-extracted messages and ensure proper WhatsApp formatting
 * Handles user messages (right side) and other person messages (left side)
 */
export function parseWhatsAppOCRMessages(
  extractedMessages: ExtractedMessage[],
  connectionName?: string
): Array<{ sender: string; text: string; timestamp?: Date }> {
  // Messages are already in order from OCR
  // Just normalize sender names
  return extractedMessages.map((msg) => {
    // Normalize sender: 'user' stays as 'user', 'other' becomes connection name or 'other'
    const sender = msg.sender === 'user' 
      ? 'user' 
      : (connectionName || 'other');
    
    // Handle stickers and images
    let text = msg.text;
    if (msg.isSticker) {
      text = '[Sticker]';
    } else if (msg.isImage) {
      text = '[Image]';
    }

    return {
      sender,
      text: text.trim(),
      // Timestamps can be added later if needed
    };
  });
}

/**
 * Merge messages from multiple screenshots while preserving order
 */
export function mergeScreenshotMessages(
  screenshotMessages: Array<Array<{ sender: string; text: string; timestamp?: Date }>>
): Array<{ sender: string; text: string; timestamp?: Date }> {
  // Flatten all messages while preserving order
  const merged: Array<{ sender: string; text: string; timestamp?: Date }> = [];
  
  for (const messages of screenshotMessages) {
    merged.push(...messages);
  }
  
  return merged;
}

