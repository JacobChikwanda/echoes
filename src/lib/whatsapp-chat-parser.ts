export interface ParsedMessage {
  timestamp: Date;
  senderName: string; // Raw name from WhatsApp
  isFromUser: boolean; // Logic-based flag
  text: string;
}

/**
 * Parse WhatsApp chat export format with strict regex
 * Format: [MM/DD, H:MM AM/PM] Name: Message
 * Uses strict pattern: /^\[(\d{1,2}\/\d{1,2}),\s(\d{1,2}:\d{2}\s(?:AM|PM))\]\s([^:]+):\s(.*)$/
 * 
 * @param rawText - The raw WhatsApp chat export text
 * @param userAlias - The sender name that represents the user (from "Who is Who" step)
 */
export function parseWhatsAppChat(
  rawText: string, 
  userAlias: string  // The selected user alias from "Who is Who" step
): ParsedMessage[] {
  // Strict regex: /^\[(\d{1,2}\/\d{1,2}),\s(\d{1,2}:\d{2}\s(?:AM|PM))\]\s([^:]+):\s(.*)$/
  const messagePattern = /^\[(\d{1,2}\/\d{1,2}),\s(\d{1,2}:\d{2}\s(?:AM|PM))\]\s([^:]+):\s(.*)$/;

  const lines = rawText.split('\n');
  const results: ParsedMessage[] = [];
  let currentMessage: { sender: string; text: string[]; timestamp?: Date } | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    
    // Skip empty lines
    if (!trimmed) continue;
    
    // Skip system messages
    if (
      trimmed.toLowerCase().includes('messages are end-to-end encrypted') ||
      trimmed.toLowerCase().includes('this chat is end-to-end encrypted') ||
      trimmed.toLowerCase().includes('you joined') ||
      trimmed.toLowerCase().includes('you left')
    ) {
      continue;
    }
    
    // Check if this is a new message
    const match = trimmed.match(messagePattern);
    
    if (match) {
      // Save previous message if exists
      if (currentMessage && currentMessage.text.length > 0) {
        const fullText = currentMessage.text.join(' ').trim();
        if (fullText.length > 0) {
          // Use userAlias to determine if message is from user (case-insensitive comparison)
          const isFromUser = currentMessage.sender.trim().toLowerCase() === userAlias.trim().toLowerCase();
          results.push({
            timestamp: currentMessage.timestamp || new Date(),
            senderName: currentMessage.sender.trim(),
            isFromUser,
            text: fullText // Clean text without metadata prefix
          });
        }
      }
      
      // Parse timestamp
      const dateStr = match[1]; // MM/DD
      const timeStr = match[2]; // HH:MM AM/PM
      let timestamp: Date | undefined;
      
      try {
        const currentYear = new Date().getFullYear();
        const [month, day] = dateStr.split('/').map(Number);
        const [time, period] = timeStr.split(/\s+(AM|PM)/i);
        const [hour, minute] = time.split(':').map(Number);
        
        let hour24 = hour;
        if (period?.toUpperCase() === 'PM' && hour !== 12) {
          hour24 = hour + 12;
        } else if (period?.toUpperCase() === 'AM' && hour === 12) {
          hour24 = 0;
        }
        
        timestamp = new Date(currentYear, month - 1, day, hour24, minute);
      } catch (e) {
        // Timestamp parsing failed, use current time
        timestamp = new Date();
      }
      
      // Extract sender name and message text (text should ONLY contain message content, no metadata)
      const senderName = match[3].trim();
      const messageText = match[4].trim(); // This is the clean message text without metadata prefix
      
      currentMessage = {
        sender: senderName,
        text: [messageText],
        timestamp,
      };
    } else if (currentMessage) {
      // Continuation line - append to current message
      currentMessage.text.push(trimmed);
    }
  }
  
  // Save last message
  if (currentMessage && currentMessage.text.length > 0) {
    const fullText = currentMessage.text.join(' ').trim();
    if (fullText.length > 0) {
      // Use userAlias to determine if message is from user (case-insensitive comparison)
      const isFromUser = currentMessage.sender.trim().toLowerCase() === userAlias.trim().toLowerCase();
      results.push({
        timestamp: currentMessage.timestamp || new Date(),
        senderName: currentMessage.sender.trim(),
        isFromUser,
        text: fullText // Clean text without metadata prefix
      });
    }
  }

  return results;
}

