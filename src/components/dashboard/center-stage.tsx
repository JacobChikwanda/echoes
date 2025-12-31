'use client';

import { useState, useEffect } from 'react';
import { ChatMessage } from './chat-message';
import { ChatInput } from './chat-input';
import { EmptyCircle } from './empty-circle';
import { ChatStream } from './chat-stream';
import { Skeleton } from '@/components/ui/skeleton';

interface CenterStageProps {
  activePersonaId?: string;
  activePersona?: string;
  selectedMessageId?: string;
  onMessageClick?: (messageId: string) => void;
  onAddConnection?: () => void;
  onMessagesSynced?: () => void;
  nextMove?: string;
  isAnalyzing?: boolean;
}

interface Message {
  id: string;
  text: string;
  sender: 'user' | string;
  signal?: 'red-flag' | 'missed-dive' | null;
  missedDiveTopic?: string;
}

export function CenterStage({
  activePersonaId,
  activePersona,
  selectedMessageId,
  onMessageClick,
  onAddConnection,
  onMessagesSynced,
  nextMove,
  isAnalyzing,
}: CenterStageProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (activePersonaId) {
      fetchMessages();
    } else {
      setMessages([]);
    }
  }, [activePersonaId]);

  const fetchMessages = async () => {
    if (!activePersonaId) return;
    setIsLoading(true);
    try {
      const response = await fetch(`/api/messages?targetPersonaId=${activePersonaId}`);
      if (response.ok) {
        const data = await response.json();
        // Map database messages to component format
        const mappedMessages = (data.messages || []).map((msg: any) => ({
          id: msg.id,
          text: msg.text,
          sender: msg.sender === 'user' ? 'user' : 'other',
          signal: msg.signal || null,
          missedDiveTopic: msg.metadata ? JSON.parse(msg.metadata).missedDiveTopic : undefined,
        }));
        setMessages(mappedMessages);
      }
    } catch (error) {
      console.error('Error fetching messages:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleMessagesSynced = async () => {
    await fetchMessages();
    // Trigger analysis after syncing
    if (activePersonaId && onMessagesSynced) {
      onMessagesSynced();
    }
  };

  if (!activePersonaId) {
    return (
      <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAF7F5] shadow-[inset_0_0_40px_rgba(0,0,0,0.05)]">
        <EmptyCircle onAddConnection={onAddConnection || (() => {})} />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[#1A1412]">
      {/* Status Indicator */}
      <div className="flex justify-center pt-4 pb-2">
        <div className="px-4 py-2 bg-[#26201D] border border-[#3D2A1F] rounded-full">
          <p className="text-xs" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
            {isAnalyzing ? (
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 bg-primary rounded-full animate-pulse" />
                Analyzing {activePersona}...
              </span>
            ) : activePersona ? (
              `Ready - ${activePersona}`
            ) : (
              'Ready'
            )}
          </p>
        </div>
      </div>

      {/* Chat Area - No container, bubbles float on background */}
      {messages.length === 0 && !isLoading ? (
        <ChatStream
          targetPersonaId={activePersonaId!}
          onStreamComplete={handleMessagesSynced}
          connectionName={activePersona}
        />
      ) : (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex gap-3">
                  <Skeleton className="h-10 w-10 rounded-full bg-[#26201D]" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-24 bg-[#26201D]" />
                    <Skeleton className="h-16 w-full bg-[#26201D]" />
                  </div>
                </div>
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-sm" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
                Start a conversation or paste a chat...
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <ChatMessage
                key={msg.id}
                id={msg.id}
                text={msg.text}
                sender={msg.sender === 'user' ? 'user' : 'other'}
                signal={msg.signal}
                missedDiveTopic={msg.missedDiveTopic}
                onClick={() => onMessageClick?.(msg.id)}
              />
            ))
          )}
        </div>
      )}

      {/* Prediction Bar */}
      {nextMove && (
        <div className="px-4 pb-2">
          <div className="bg-[#26201D]/60 backdrop-blur-sm border border-[#3D2A1F]/50 rounded-lg px-4 py-2">
            <p className="text-xs" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
              <span className="mr-2">🔮</span>
              <span className="font-medium" style={{ color: 'rgba(255, 245, 240, 0.87)' }}>Next Move:</span>{' '}
              {nextMove}
            </p>
          </div>
        </div>
      )}

      {/* Chat Input */}
      <ChatInput
        targetPersonaId={activePersonaId}
        onMessagesSynced={handleMessagesSynced}
        connectionName={activePersona?.name}
        hasMessages={messages.length > 0}
      />
    </div>
  );
}

