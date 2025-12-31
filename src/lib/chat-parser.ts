export interface ParsedMessage {
  text: string;
  sender: 'user' | string;
  timestamp?: Date;
}

export function parseChatData(rawText: string, connectionName?: string): ParsedMessage[] {
  const lines = rawText.split('\n').filter((line) => line.trim());
  const messages: ParsedMessage[] = [];
  let currentSender: string | null = null;
  let currentText: string[] = [];
  let currentTimestamp: Date | undefined = undefined;
  const allSenders = new Set<string>();
  
  // Detect WhatsApp format: [MM/DD, HH:MM AM/PM] Sender: message
  const whatsappPattern = /^\[(\d{1,2}\/\d{1,2}),?\s*(\d{1,2}:\d{2}\s*(AM|PM))\]\s*([^:]+):\s*(.+)$/i;
  
  for (const line of lines) {
    // Try WhatsApp format first (most reliable for timestamps)
    const whatsappMatch = line.match(whatsappPattern);
    
    if (whatsappMatch) {
      // Save previous message if exists
      if (currentSender && currentText.length > 0) {
        messages.push({
          text: currentText.join(' '),
          sender: currentSender === 'You' || currentSender.toLowerCase() === 'me' ? 'user' : currentSender,
          timestamp: currentTimestamp,
        });
        allSenders.add(currentSender);
      }
      
      // Parse timestamp from WhatsApp format
      const dateStr = whatsappMatch[1]; // MM/DD
      const timeStr = whatsappMatch[2]; // HH:MM AM/PM
      let timestamp: Date | undefined;
      
      try {
        const [month, day] = dateStr.split('/').map(Number);
        const [time, period] = timeStr.split(/\s+(AM|PM)/i);
        const [hour, minute] = time.split(':').map(Number);
        
        const now = new Date();
        let year = now.getFullYear();
        let hour24 = hour;
        
        if (period?.toUpperCase() === 'PM' && hour !== 12) {
          hour24 = hour + 12;
        } else if (period?.toUpperCase() === 'AM' && hour === 12) {
          hour24 = 0;
        }
        
        // Create timestamp with current year first
        const parsedDate = new Date(year, month - 1, day, hour24, minute);
        
        // If the parsed date is more than 6 months in the future, assume it's from previous year
        // This handles cases where chats are from December but we're in January
        const sixMonthsFromNow = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000);
        if (parsedDate > sixMonthsFromNow) {
          year = year - 1;
          timestamp = new Date(year, month - 1, day, hour24, minute);
        } else {
          timestamp = parsedDate;
        }
      } catch (e) {
        // Timestamp parsing failed, continue without it
        timestamp = undefined;
      }
      
      const sender = whatsappMatch[4].trim();
      const text = whatsappMatch[5].trim();
      
      currentSender = sender;
      currentText = [text];
      currentTimestamp = timestamp;
      allSenders.add(sender);
      continue;
    }
    
    // Fallback to other patterns (existing logic for non-WhatsApp formats)
    const colonMatch = line.match(/^([^:]+):\s*(.+)$/);
    const bracketMatch = line.match(/^\[.*?\]\s*([^:]+):\s*(.+)$/);
    const dashMatch = line.match(/^([^-]+)\s*-\s*(.+)$/);

    let sender: string | null = null;
    let text: string | null = null;

    if (colonMatch) {
      sender = colonMatch[1].trim();
      text = colonMatch[2].trim();
    } else if (bracketMatch) {
      sender = bracketMatch[1].trim();
      text = bracketMatch[2].trim();
    } else if (dashMatch) {
      sender = dashMatch[1].trim();
      text = dashMatch[2].trim();
    }

    if (sender && text) {
      // Save previous message if exists
      if (currentSender && currentText.length > 0) {
        messages.push({
          text: currentText.join(' '),
          sender: currentSender === 'You' || currentSender.toLowerCase() === 'me' ? 'user' : currentSender,
          timestamp: currentTimestamp,
        });
        allSenders.add(currentSender);
      }
      currentSender = sender;
      currentText = [text];
      currentTimestamp = undefined; // No timestamp in non-WhatsApp format
      allSenders.add(sender);
    } else if (currentSender) {
      // Continuation of previous message
      currentText.push(line.trim());
    } else {
      // First line without sender - assume it's from user
      if (messages.length === 0) {
        currentSender = 'user';
        currentText = [line.trim()];
        currentTimestamp = undefined;
      }
    }
  }

  // Save last message
  if (currentSender && currentText.length > 0) {
    messages.push({
      text: currentText.join(' '),
      sender: currentSender === 'You' || currentSender.toLowerCase() === 'me' ? 'user' : currentSender,
      timestamp: currentTimestamp,
    });
    allSenders.add(currentSender);
  }

  // Identify which sender is "user" based on connection name
  // If we have a connection name and multiple senders, identify which is the user
  if (connectionName && allSenders.size >= 2) {
    const uniqueSenders = Array.from(allSenders);
    const connectionNameLower = connectionName.toLowerCase().trim();
    
    // Find sender that matches connection name (the other person, not the user)
    const matchingSender = uniqueSenders.find((s) => {
      const sLower = s.toLowerCase().trim();
      // Exact match
      if (sLower === connectionNameLower) return true;
      // Connection name is part of sender name (e.g., "Alix" in "Sis. Alix Chigali")
      if (sLower.includes(connectionNameLower)) return true;
      // Sender name is part of connection name
      if (connectionNameLower.includes(sLower)) return true;
      // Word-by-word match
      const connectionWords = connectionNameLower.split(/\s+/);
      const senderWords = sLower.split(/\s+/);
      return connectionWords.some(word => senderWords.includes(word)) ||
             senderWords.some(word => connectionWords.includes(word));
    });
    
    // If we found a match, the other sender is "user"
    // Normalize all messages: matching sender stays as-is, other becomes "user"
    if (matchingSender) {
      return messages.map((msg) => ({
        ...msg,
        sender: msg.sender === matchingSender ? msg.sender : 'user',
      }));
    }
  }

  return messages.length > 0 ? messages : [{ text: rawText, sender: 'user' }];
}

