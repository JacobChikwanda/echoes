'use client';

import { useState, useMemo } from 'react';
import { X, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface MagicDropzoneProps {
  onTextPaste: (text: string) => void;
  connectionName?: string;
  isParsing?: boolean;
}

// Strict WhatsApp parser regex
const WHATSAPP_MESSAGE_REGEX = /^\[(\d{1,2}\/\d{1,2}),\s(\d{1,2}:\d{2}\s(?:AM|PM))\]\s([^:]+):\s(.*)$/;

export function MagicDropzone({
  onTextPaste,
  connectionName,
  isParsing = false,
}: MagicDropzoneProps) {
  const [pastedText, setPastedText] = useState('');
  const { info } = useToast();

  // Count messages in pasted text
  const messageCount = useMemo(() => {
    if (!pastedText.trim()) return 0;
    const lines = pastedText.split('\n');
    return lines.filter(line => WHATSAPP_MESSAGE_REGEX.test(line.trim())).length;
  }, [pastedText]);

  const handleTextAreaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const text = e.target.value;
    setPastedText(text);
    
    if (text.trim().length > 50) {
      // Count messages and find message start indices
      const lines = text.split('\n');
      const messageIndices: number[] = [];
      
      lines.forEach((line, index) => {
        if (WHATSAPP_MESSAGE_REGEX.test(line.trim())) {
          messageIndices.push(index);
        }
      });
      
      if (messageIndices.length > 30) {
        // Keep only the latest 30 messages
        // Get the last 30 message start indices
        const last30Indices = messageIndices.slice(-30);
        const firstIndex = last30Indices[0];
        
        // Reconstruct text with only the last 30 messages (including continuation lines)
        const limitedText = lines.slice(firstIndex).join('\n');
        setPastedText(limitedText);
        
        // Show toast
        info('Analyzing the most recent 30 messages for high-accuracy coaching.');
        
        // Trigger paste handler with limited text
        onTextPaste(limitedText);
      } else {
        // Less than 30 messages, proceed normally
        onTextPaste(text);
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const text = e.clipboardData.getData('text');
    if (text.length > 50) {
      setPastedText(text);
      
      // Count messages and find message start indices
      const lines = text.split('\n');
      const messageIndices: number[] = [];
      
      lines.forEach((line, index) => {
        if (WHATSAPP_MESSAGE_REGEX.test(line.trim())) {
          messageIndices.push(index);
        }
      });
      
      if (messageIndices.length > 30) {
        // Keep only the latest 30 messages
        // Get the last 30 message start indices
        const last30Indices = messageIndices.slice(-30);
        const firstIndex = last30Indices[0];
        
        // Reconstruct text with only the last 30 messages (including continuation lines)
        const limitedText = lines.slice(firstIndex).join('\n');
        setPastedText(limitedText);
        
        // Show toast
        info('Analyzing the most recent 30 messages for high-accuracy coaching.');
        
        // Trigger paste handler with limited text
        onTextPaste(limitedText);
      } else {
        onTextPaste(text);
      }
    }
  };

  return (
    <div className="space-y-4">
      {isParsing ? (
        <div className="flex flex-col items-center justify-center text-center space-y-4 py-8">
          <Loader2 className="h-8 w-8 animate-spin" style={{ color: '#14B8A6' }} />
          <div>
            <p className="text-base font-medium mb-1" style={{ color: '#E7DEC8' }}>
              Parsing chat...
            </p>
            <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
              Analyzing message format and extracting participants
            </p>
          </div>
        </div>
      ) : (
        <div className="relative">
          <textarea
            onPaste={handlePaste}
            onChange={handleTextAreaChange}
            value={pastedText}
            placeholder="[12/30, 4:46 PM] Name: Message..."
            className="w-full min-h-[300px] p-4 rounded-lg border resize-none font-mono text-sm"
            style={{
              backgroundColor: '#26201D',
              borderColor: '#3C2A21',
              color: '#E8E3DF',
            }}
          />
          {pastedText && (
            <button
              onClick={() => {
                setPastedText('');
              }}
              className="absolute top-2 right-2 p-1 rounded hover:bg-[#1A120B] transition-colors"
            >
              <X className="h-4 w-4" style={{ color: '#E8E3DF' }} />
            </button>
          )}
          <div className="mt-2 text-right">
            <span className="text-xs" style={{ color: 'rgba(232, 227, 223, 0.6)' }}>
              Messages: {messageCount} / 30
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

