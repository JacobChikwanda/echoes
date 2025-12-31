export interface CleanedChat {
  participantA: string;
  participantB: string;
  messages: Array<{
    sender: string;
    text: string;
    timestamp?: Date;
  }>;
  summary: string;
  originalMessages?: Array<{
    sender: string;
    text: string;
    timestamp?: Date;
  }>;
}

const SYSTEM_MESSAGES = [
  'messages are end-to-end encrypted',
  'this chat is end-to-end encrypted',
  'you joined',
  'you left',
  'security code changed',
  'read receipt',
  'delivered',
  'typing...',
  'online',
  'last seen',
  'image omitted',
  'video omitted',
  'audio omitted',
  'document omitted',
  'sticker omitted',
  'gif omitted',
  'location:',
  'live location',
  'contact card',
  'deleted',
  'this message was deleted',
];

// WhatsApp date patterns
const DATE_PATTERNS = [
  /^\[\d{1,2}\/\d{1,2}\/\d{2,4},?\s*\d{1,2}:\d{2}(?::\d{2})?\s*(AM|PM)?\]/i, // [12/19/24, 6:08 PM] or [12/19, 6:08]
  /^\d{1,2}\/\d{1,2}\/\d{2,4},?\s*\d{1,2}:\d{2}(?::\d{2})?\s*(AM|PM)?\s*-/i, // 12/19/24, 6:08 PM -
  /^\[\d{1,2}\.\d{1,2}\.\d{2,4},?\s*\d{1,2}:\d{2}(?::\d{2})?\]/i, // [12.19.24, 6:08]
];

export function cleanAndLimitChat(
  rawText: string,
  participantA?: string,
  participantB?: string
): CleanedChat {
  const lines = rawText.split('\n').filter((line) => line.trim());
  const messages: Array<{ sender: string; text: string; timestamp?: Date }> = [];
  
  let currentSender: string | null = null;
  let currentText: string[] = [];
  let allSenders = new Set<string>();

  // Parse messages
  for (const line of lines) {
    const trimmed = line.trim();
    
    // Skip empty lines
    if (!trimmed) continue;
    
    // Skip system messages
    if (SYSTEM_MESSAGES.some((sys) => trimmed.toLowerCase().includes(sys.toLowerCase()))) {
      continue;
    }

    // Skip lines that are just dates/times
    if (DATE_PATTERNS.some((pattern) => pattern.test(trimmed) && !trimmed.includes(':'))) {
      continue;
    }

    let sender: string | null = null;
    let text: string | null = null;
    let cleanedLine = trimmed;

    // Pattern 1: "[Date/Time] Sender: message" (most common WhatsApp format)
    const bracketColonMatch = cleanedLine.match(/^\[([^\]]+)\]\s*([^:]+):\s*(.+)$/);
    if (bracketColonMatch) {
      sender = bracketColonMatch[2].trim();
      text = bracketColonMatch[3].trim();
    } else {
      // Pattern 2: "Date/Time - Sender: message" (alternative format)
      const dateDashMatch = cleanedLine.match(/^[^\]]*\d{1,2}[\/\.]\d{1,2}[\/\.]\d{2,4}[^\]]*\s*-\s*([^:]+):\s*(.+)$/);
      if (dateDashMatch) {
        sender = dateDashMatch[1].trim();
        text = dateDashMatch[2].trim();
      } else {
        // Pattern 3: "Sender: message" (simple format)
        const colonMatch = cleanedLine.match(/^([^:]+):\s*(.+)$/);
        if (colonMatch) {
          sender = colonMatch[1].trim();
          text = colonMatch[2].trim();
        } else {
          // Pattern 4: "Sender - message" (dash format)
          const dashMatch = cleanedLine.match(/^([^-]+)\s*-\s*(.+)$/);
          if (dashMatch) {
            sender = dashMatch[1].trim();
            text = dashMatch[2].trim();
          }
        }
      }
    }

    // Clean sender name - remove common prefixes/suffixes
    if (sender) {
      sender = sender
        .replace(/^\+?\d+[\s-]?/, '') // Remove phone numbers at start
        .replace(/\s*\([^)]+\)\s*$/, '') // Remove parentheses at end
        .replace(/\s*\[[^\]]+\]\s*$/, '') // Remove brackets at end
        .trim();
    }

    if (sender && text && text.length > 0) {
      // Save previous message if exists
      if (currentSender && currentText.length > 0) {
        const fullText = currentText.join(' ').trim();
        if (fullText.length > 0) {
          messages.push({
            sender: currentSender,
            text: fullText,
          });
          allSenders.add(currentSender);
        }
      }
      currentSender = sender;
      currentText = [text];
      allSenders.add(sender);
    } else if (currentSender && trimmed.length > 0) {
      // Continuation of previous message (multi-line)
      // Only add if it's not just whitespace or a date
      if (!DATE_PATTERNS.some((p) => p.test(trimmed))) {
        currentText.push(trimmed);
      }
    }
  }

  // Save last message
  if (currentSender && currentText.length > 0) {
    messages.push({
      sender: currentSender,
      text: currentText.join(' '),
    });
    allSenders.add(currentSender);
  }

  // Get unique senders
  const uniqueSenders = Array.from(allSenders);
  
  // Determine participants
  let finalParticipantA = participantA || 'You';
  let finalParticipantB = participantB || 'Unknown';

  if (uniqueSenders.length >= 2) {
    if (!participantA && !participantB) {
      // Check if "You" is in the senders
      const hasYou = uniqueSenders.some(
        (s) => s.toLowerCase() === 'you' || s.toLowerCase() === 'me'
      );
      
      if (hasYou) {
        // One is "You", the other is the connection
        const youSender = uniqueSenders.find(
          (s) => s.toLowerCase() === 'you' || s.toLowerCase() === 'me'
        )!;
        finalParticipantA = 'You';
        finalParticipantB = uniqueSenders.find((s) => s !== youSender) || 'Unknown';
      } else {
        // Need user to label - both are unknown
        finalParticipantA = uniqueSenders[0];
        finalParticipantB = uniqueSenders[1];
      }
    } else if (participantA && !participantB) {
      // Find the other participant
      finalParticipantB = uniqueSenders.find((s) => s !== participantA) || 'Unknown';
    }
  } else if (uniqueSenders.length === 1) {
    // Only one sender - assume it's the other person
    finalParticipantB = uniqueSenders[0];
  }

  // Normalize sender names in messages
  const normalizedMessages = messages.map((msg) => ({
    ...msg,
    sender: msg.sender === finalParticipantA ? 'user' : finalParticipantB,
  }));

  // Limit to most recent 40-50 messages for token efficiency
  const limitedMessages = normalizedMessages.slice(-45);

  // Generate summary
  const messageCount = limitedMessages.length;
  const timeRange = 'recent';
  const summary = `${messageCount} messages between ${finalParticipantA} and ${finalParticipantB} (${timeRange})`;

  return {
    participantA: finalParticipantA,
    participantB: finalParticipantB,
    messages: limitedMessages,
    summary,
    originalMessages: messages.slice(-50), // Keep original sender names for labeling
  };
}

