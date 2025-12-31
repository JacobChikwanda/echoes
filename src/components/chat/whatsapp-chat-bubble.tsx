'use client';

import { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { CheckCheck, Flag, CheckCircle, Lightbulb, MessageSquare } from 'lucide-react';
import { InsightPopup, InsightType } from './insight-popup';

interface WhatsAppChatBubbleProps {
  message: {
    id: string;
    text: string;
    sender: 'user' | string;
    isFromUser?: boolean; // Explicit flag for user messages
    createdAt: Date;
    signal?: 'red-flag' | 'missed-dive' | null;
    tagType?: 'red-flag' | 'green-flag' | 'opportunity' | 'coaching-note';
    insight?: string;
    coachingNote?: {
      insight: string;
      audioUrl?: string;
    };
  };
  personaName?: string;
  showTail: boolean;
  isConsecutive: boolean;
  isHighlighted?: boolean;
}

export function WhatsAppChatBubble({ message, personaName, showTail, isConsecutive, isHighlighted }: WhatsAppChatBubbleProps) {
  const [showPopup, setShowPopup] = useState(false);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  // Use isFromUser flag if available, otherwise fallback to sender === 'user'
  const isUser = message.isFromUser ?? (message.sender === 'user');
  const senderName = isUser ? 'You' : (personaName || 'Other');
  // Format timestamp as WhatsApp format: "12/30, 4:46 PM"
  const formatTimestamp = (date: Date | string) => {
    const dateObj = date instanceof Date ? date : new Date(date);
    const month = dateObj.getMonth() + 1;
    const day = dateObj.getDate();
    const time = dateObj.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    return `${month}/${day}, ${time}`;
  };
  
  // Use parsed timestamp from database (should be Date object from Prisma)
  const time = formatTimestamp(message.createdAt);

  // Determine tag type and insight
  const tagType: InsightType | null = message.tagType || 
    (message.signal === 'red-flag' ? 'red-flag' : 
     message.signal === 'missed-dive' ? 'opportunity' : 
     message.coachingNote ? 'coaching-note' : null);
  
  // Get insight - prioritize message.insight, then coachingNote.insight
  // For coaching notes, both should have the same value, but check both to be safe
  const insight = message.insight || message.coachingNote?.insight || '';
  
  // Show icon if we have a tagType (even if insight is missing, we'll show a default)
  // Only hide if it's a generic fallback message
  const shouldShowIcon = tagType && (
    !insight || 
    (insight.trim() !== '' && 
     !insight.includes('detected in this message') && 
     !insight.includes('Coaching note for this message'))
  );
  
  // Debug: Log if we have tagType but no insight (to catch extraction issues)
  if (tagType && !insight && process.env.NODE_ENV === 'development') {
    console.warn('TagType found but no insight:', {
      tagType,
      messageId: message.id,
      hasMessageInsight: !!message.insight,
      hasCoachingNote: !!message.coachingNote,
      coachingNoteInsight: message.coachingNote?.insight,
    });
  }

  const handleInsightClick = (e: React.MouseEvent) => {
    if (!tagType && !message.coachingNote) return;
    // Center popup on screen
    setShowPopup(true);
  };

  // Icon mapping - properly sized icons
  const getIcon = () => {
    if (!tagType) return null;
    const iconProps = { className: 'h-3.5 w-3.5', style: {} as React.CSSProperties };
    switch (tagType) {
      case 'red-flag':
        return <Flag {...iconProps} style={{ color: '#A0522D' }} />;
      case 'green-flag':
        return <CheckCircle {...iconProps} style={{ color: '#20B2AA' }} />;
      case 'opportunity':
        return <Lightbulb {...iconProps} style={{ color: '#14B8A6' }} />;
      case 'coaching-note':
        return <MessageSquare {...iconProps} style={{ color: '#E7DEC8' }} />;
      default:
        return null;
    }
  };

  return (
    <motion.div
      ref={bubbleRef}
      initial={{ opacity: 0, y: 10 }}
      animate={{ 
        opacity: 1, 
        y: 0,
        boxShadow: isHighlighted ? '0 0 20px rgba(20, 184, 166, 0.6)' : 'none',
      }}
      transition={{ duration: 0.3 }}
      className={`flex ${isUser ? 'justify-end' : 'justify-start'} ${!isConsecutive ? 'mt-2' : 'mt-0.5'} relative min-w-0`}
      id={`message-${message.id}`}
    >
      <div
        className={`relative max-w-[70%] min-w-0 flex flex-col ${
          isUser
            ? 'bg-[#14B8A6] text-[#1A120B]'
            : 'bg-[#3C2A21] text-[#E7DEC8]'
        } ${
          isHighlighted
            ? 'ring-2 ring-[#14B8A6] ring-opacity-60'
            : ''
        }`}
        style={{
          borderRadius: showTail
            ? isUser
              ? '7px 7px 0 7px'
              : '7px 7px 7px 0'
            : '7px',
        }}
      >
        {/* Signal Icon - positioned in top-right corner */}
        {shouldShowIcon && tagType && (
          <motion.button
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9 }}
            onClick={(e) => {
              e.stopPropagation();
              handleInsightClick(e);
            }}
            className="absolute top-2 right-2 p-1 rounded-full transition-all cursor-pointer z-10"
            style={{
              backgroundColor: '#1A120B',
              border: `2px solid ${tagType === 'red-flag' ? '#A0522D' : tagType === 'green-flag' ? '#20B2AA' : tagType === 'opportunity' ? '#14B8A6' : '#E7DEC8'}`,
              boxShadow: '0 2px 4px rgba(0, 0, 0, 0.3)',
            }}
            aria-label={tagType}
            title={insight || tagType}
          >
            {getIcon()}
          </motion.button>
        )}

        {/* Message Content */}
        <div 
          className={`px-3 pt-2 pb-1 flex-1 ${tagType || message.coachingNote ? 'cursor-pointer' : ''}`}
          onClick={tagType || message.coachingNote ? handleInsightClick : undefined}
        >
          <p className="text-sm leading-relaxed">{message.text}</p>
        </div>

        {/* Bottom Layer: Timestamp */}
        <div className={`flex items-center justify-end gap-1 px-3 pb-2 pt-1 ${isUser ? 'text-[#1A120B]/70' : 'text-[#E7DEC8]/60'}`}>
          <span className="text-[10px]">{time}</span>
          {isUser && (
            <CheckCheck className="h-3 w-3" style={{ opacity: 0.7 }} />
          )}
        </div>

        {/* Tail for user messages (right) */}
        {showTail && isUser && (
          <div
            className="absolute -bottom-[6px] right-0 w-3 h-3 overflow-hidden"
            style={{
              backgroundColor: '#14B8A6',
            }}
          >
            <div
              className="absolute -top-1 -right-1 w-4 h-4 rotate-45"
              style={{
                backgroundColor: '#14B8A6',
              }}
            />
          </div>
        )}
        
        {/* Tail for other messages (left) */}
        {showTail && !isUser && (
          <div
            className="absolute -bottom-[6px] left-0 w-3 h-3 overflow-hidden"
            style={{
              backgroundColor: '#3C2A21',
            }}
          >
            <div
              className="absolute -top-1 -left-1 w-4 h-4 rotate-45"
              style={{
                backgroundColor: '#3C2A21',
              }}
            />
          </div>
        )}
      </div>

      {/* Insight Popup - Show with insight or default message */}
      {showPopup && tagType && (
        <InsightPopup
          type={tagType}
          insight={insight && insight.trim() !== '' 
            ? insight 
            : tagType === 'red-flag' 
              ? 'This message has been flagged for review. Check the analysis for details.'
              : tagType === 'green-flag'
              ? 'This message shows positive signals in the conversation.'
              : tagType === 'opportunity'
              ? 'This message represents a missed opportunity to advance your goal.'
              : 'Coaching note available for this message.'}
          messageId={message.id}
          onClose={() => setShowPopup(false)}
          audioUrl={message.coachingNote?.audioUrl}
        />
      )}
    </motion.div>
  );
}

