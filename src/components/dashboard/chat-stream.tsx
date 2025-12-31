'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChatMessage } from './chat-message';
import { parseChatData } from '@/lib/chat-parser';
import { syncChatMessages } from '@/app/actions/chat';
import { createClient } from '@/lib/supabase/client';

interface ChatStreamProps {
  targetPersonaId: string;
  onStreamComplete?: () => void;
  connectionName?: string;
}

export function ChatStream({ targetPersonaId, onStreamComplete, connectionName }: ChatStreamProps) {
  // Disable sending new messages - temporarily disabled for current version
  const MESSAGE_SENDING_DISABLED = true;

  const [streamingMessages, setStreamingMessages] = useState<Array<{
    id: string;
    text: string;
    sender: 'user' | string;
    signal?: 'red-flag' | 'missed-dive' | null;
  }>>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isThinking, setIsThinking] = useState(false);

  const handlePaste = async (e: React.ClipboardEvent) => {
    const pastedText = e.clipboardData.getData('text');
    
    // Disable small paste (new messages) if message sending is disabled
    if (MESSAGE_SENDING_DISABLED && pastedText.length <= 100) {
      e.preventDefault();
      return;
    }
    
    if (pastedText.length > 100) {
      // Large paste - likely a chat export (keep enabled)
      e.preventDefault();
      await streamMessages(pastedText);
    }
  };

  const streamMessages = async (rawText: string) => {
    setIsStreaming(true);
    setIsThinking(true);

    try {
      // Parse messages with connection name for proper sender identification
      const parsed = parseChatData(rawText, connectionName);
      
      // Save raw file to Supabase Storage
      const supabase = createClient();
      const fileName = `${targetPersonaId}/${Date.now()}.txt`;
      const { error: uploadError } = await supabase.storage
        .from('chat-uploads')
        .upload(fileName, new Blob([rawText], { type: 'text/plain' }));

      if (uploadError) {
        console.error('Error uploading file:', uploadError);
      }

      // Stream messages with fade-in effect
      for (let i = 0; i < parsed.length; i++) {
        const msg = parsed[i];
        setStreamingMessages((prev) => [
          ...prev,
          {
            id: `stream-${i}`,
            text: msg.text,
            sender: msg.sender === 'user' ? 'user' : 'other',
          },
        ]);
        
        // Small delay for streaming effect
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      // Save to database
      await syncChatMessages(targetPersonaId, parsed);
      
      // Trigger analysis
      setIsThinking(true);
      onStreamComplete?.();
    } catch (error) {
      console.error('Error streaming messages:', error);
    } finally {
      setIsStreaming(false);
      setTimeout(() => setIsThinking(false), 2000);
    }
  };

  return (
    <>
      <div onPaste={handlePaste} className="flex-1 overflow-y-auto p-4 space-y-4">
        <AnimatePresence>
          {streamingMessages.map((msg) => (
            <ChatMessage
              key={msg.id}
              id={msg.id}
              text={msg.text}
              sender={msg.sender}
              signal={msg.signal}
            />
          ))}
        </AnimatePresence>
        {isStreaming && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex justify-center"
          >
            <div className="text-xs" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
              Streaming messages...
            </div>
          </motion.div>
        )}
      </div>
      {isThinking && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="px-4 pb-2"
        >
          <div className="bg-[#26201D] border border-[#3D2A1F] rounded-lg px-4 py-2">
            <p className="text-xs flex items-center gap-2" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
              <span className="h-2 w-2 bg-primary rounded-full animate-pulse" />
              Thinking...
            </p>
          </div>
        </motion.div>
      )}
    </>
  );
}

