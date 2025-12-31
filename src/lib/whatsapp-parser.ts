import { CleanedChat } from './clean-and-limit-chat';

/**
 * WhatsApp Desktop Export Format Parser
 * Format: [MM/DD, HH:MM AM/PM] Sender Name: message
 * Continuation lines start with ">" or are indented
 */
export function parseWhatsAppFormat(
  rawText: string,
  connectionName?: string
): CleanedChat | null {
  const lines = rawText.split('\n');
  const messages: Array<{ sender: string; text: string; timestamp?: Date }> = [];
  
  // Strict pattern: [MM/DD, H:MM AM/PM] Name: Message
  // Format: [12/30, 4:46 PM] Alix: Hey
  // No optional comma, strict spacing
  const messagePattern = /^\[(\d{1,2}\/\d{1,2}),\s(\d{1,2}:\d{2}\s(?:AM|PM))\]\s([^:]+):\s(.*)$/;
  
  let currentMessage: { sender: string; text: string[]; timestamp?: Date } | null = null;
  const allSenders = new Set<string>();
  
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
          messages.push({
            sender: currentMessage.sender.trim(),
            text: fullText,
            timestamp: currentMessage.timestamp,
          });
          allSenders.add(currentMessage.sender.trim());
        }
      }
      
      // Parse timestamp (optional - we'll try to parse it)
      const dateStr = match[1]; // MM/DD
      const timeStr = match[2]; // HH:MM AM/PM
      let timestamp: Date | undefined;
      
      try {
        // Parse the date using current year (2025)
        const [month, day] = dateStr.split('/').map(Number);
        const [time, period] = timeStr.split(/\s+(AM|PM)/i);
        const [hour, minute] = time.split(':').map(Number);
        
        const year = 2025; // Use current year as specified
        let hour24 = hour;
        
        if (period?.toUpperCase() === 'PM' && hour !== 12) {
          hour24 = hour + 12;
        } else if (period?.toUpperCase() === 'AM' && hour === 12) {
          hour24 = 0;
        }
        
        timestamp = new Date(year, month - 1, day, hour24, minute);
      } catch (e) {
        // Timestamp parsing failed, that's okay
        timestamp = undefined;
      }
      
      // Start new message
      // Extract sender name and message text (text should ONLY contain message content, no metadata)
      const senderName = match[3].trim();
      const messageText = match[4].trim(); // This is the clean message text without metadata prefix
      
      currentMessage = {
        sender: senderName,
        text: [messageText],
        timestamp,
      };
      allSenders.add(senderName);
    }
    // Removed continuation line handling for strict parsing
  }
  
  // Save last message
  if (currentMessage && currentMessage.text.length > 0) {
    const fullText = currentMessage.text.join(' ').trim();
    if (fullText.length > 0) {
      messages.push({
        sender: currentMessage.sender.trim(),
        text: fullText,
        timestamp: currentMessage.timestamp,
      });
      allSenders.add(currentMessage.sender.trim());
    }
  }
  
  // If no messages found, this isn't the WhatsApp format
  if (messages.length === 0) {
    return null;
  }
  
  // Determine participants
  const uniqueSenders = Array.from(allSenders);
  
  if (uniqueSenders.length < 2) {
    // Only one sender - assume it's the connection
    return {
      participantA: 'You',
      participantB: uniqueSenders[0] || 'Unknown',
      messages: messages.map((msg) => ({
        sender: msg.sender === uniqueSenders[0] ? uniqueSenders[0] : 'user',
        text: msg.text,
        timestamp: msg.timestamp,
      })),
      summary: `${messages.length} messages from ${uniqueSenders[0] || 'Unknown'}`,
      originalMessages: messages,
    };
  }
  
  // Two or more senders - need to identify which is "You"
  // Check if connection name matches any sender
  let participantA = 'You';
  let participantB = 'Unknown';
  
  if (connectionName) {
    const connectionNameLower = connectionName.toLowerCase().trim();
    // Try to find matching sender (check if connection name appears in sender name or vice versa)
    const matchingSender = uniqueSenders.find((s) => {
      const sLower = s.toLowerCase().trim();
      // Exact match
      if (sLower === connectionNameLower) return true;
      // Connection name is part of sender name (e.g., "Alix" in "Sis. Alix Chigali")
      if (sLower.includes(connectionNameLower)) return true;
      // Sender name is part of connection name (less common but possible)
      if (connectionNameLower.includes(sLower)) return true;
      // Word-by-word match (e.g., "Alix" matches "Sis. Alix Chigali")
      const connectionWords = connectionNameLower.split(/\s+/);
      const senderWords = sLower.split(/\s+/);
      return connectionWords.some(word => senderWords.includes(word)) ||
             senderWords.some(word => connectionWords.includes(word));
    });
    
    if (matchingSender) {
      participantB = matchingSender;
      participantA = uniqueSenders.find((s) => s !== matchingSender) || 'You';
    } else {
      // Connection name doesn't match - will need "Who is Who" step
      participantA = uniqueSenders[0];
      participantB = uniqueSenders[1];
    }
  } else {
    // No connection name provided - will need "Who is Who" step
    participantA = uniqueSenders[0];
    participantB = uniqueSenders[1];
  }
  
  // Map sender: if name matches connectionName (case-insensitive), sender = target, else sender = user
  const normalizedMessages = messages.map((msg) => {
    let sender: string;
    if (connectionName) {
      const msgSenderLower = msg.sender.toLowerCase().trim();
      const connectionNameLower = connectionName.toLowerCase().trim();
      // Check if sender name matches connection name (case-insensitive)
      if (msgSenderLower === connectionNameLower || 
          msgSenderLower.includes(connectionNameLower) || 
          connectionNameLower.includes(msgSenderLower)) {
        // This is the target/persona
        sender = connectionName; // Use connectionName as sender identifier
      } else {
        // This is the user
        sender = 'user';
      }
    } else {
      // No connection name provided, use participant logic
      sender = msg.sender === participantA ? 'user' : participantB;
    }
    return {
      sender,
      text: msg.text, // Already clean text without metadata prefix
      timestamp: msg.timestamp,
    };
  });
  
  // Limit to most recent 45 messages
  const limitedMessages = normalizedMessages.slice(-45);
  
  return {
    participantA,
    participantB,
    messages: limitedMessages,
    summary: `${limitedMessages.length} messages between ${participantA} and ${participantB}`,
    originalMessages: messages.slice(-50), // Keep ORIGINAL sender names (not normalized) for labeling
  };
}

