'use client';

import { useState, useRef } from 'react';
import { Send, Upload, FileText, Sparkles, Image as ImageIcon, X } from 'lucide-react';
import { syncChatData } from '@/lib/sync-chat-data';
import { createClient } from '@/lib/supabase/client';
import { ScreenshotUploader } from './screenshot-uploader';
import { parseWhatsAppOCRMessages } from '@/lib/whatsapp-ocr-parser';
import { syncChatMessages } from '@/app/actions/chat';
import { ErrorMessage } from '@/components/ui/error-message';
import { ProgressIndicator } from '@/components/ui/progress-indicator';

interface ChatInputProps {
  targetPersonaId?: string;
  onMessagesSynced?: () => void;
  connectionName?: string;
  hasMessages?: boolean; // If true, disable uploads
}

export function ChatInput({ targetPersonaId, onMessagesSynced, connectionName, hasMessages = false }: ChatInputProps) {
  // Disable sending new messages - temporarily disabled for current version
  const MESSAGE_SENDING_DISABLED = true;
  
  // Disable uploads if chat already exists
  const UPLOADS_DISABLED = hasMessages;

  const [message, setMessage] = useState('');
  const [isPasting, setIsPasting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [showScreenshotUpload, setShowScreenshotUpload] = useState(false);
  const [isProcessingScreenshots, setIsProcessingScreenshots] = useState(false);
  const [parseProgress, setParseProgress] = useState<{ current: number; total: number; status: string } | null>(null);
  const [error, setError] = useState<{ message: string; details?: string; retry?: () => void } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handlePaste = async (e: React.ClipboardEvent) => {
    const pastedText = e.clipboardData.getData('text');
    
    // Disable uploads if chat already exists
    if (UPLOADS_DISABLED && pastedText.length > 100) {
      e.preventDefault();
      setError({
        message: 'Chat already uploaded',
        details: 'This connection already has a chat history. Uploads are disabled to prevent duplicates.',
      });
      return;
    }
    
    // Disable small paste (new messages) if message sending is disabled
    if (MESSAGE_SENDING_DISABLED && pastedText.length <= 100) {
      e.preventDefault();
      return;
    }
    
    if (pastedText.length > 100 && targetPersonaId) {
      // Large paste - likely a chat export (keep enabled)
      setIsPasting(true);
      e.preventDefault();
      
      try {
        const result = await syncChatData(targetPersonaId, pastedText, connectionName);
        if (result.success) {
          onMessagesSynced?.();
        } else {
          console.error('Error syncing pasted chat:', result.error);
        }
      } catch (error) {
        console.error('Error parsing pasted chat:', error);
      } finally {
        setIsPasting(false);
      }
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !targetPersonaId) return;
    
    // Disable uploads if chat already exists
    if (UPLOADS_DISABLED) {
      setError({
        message: 'Chat already uploaded',
        details: 'This connection already has a chat history. Uploads are disabled to prevent duplicates.',
      });
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    setIsUploading(true);
    const supabase = createClient();

    try {
      // Upload to Supabase Storage
      const fileExt = file.name.split('.').pop();
      const fileName = `${targetPersonaId}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('chat-uploads')
        .upload(fileName, file);

      if (uploadError) throw uploadError;

      // If it's a text file, read and parse it
      if (file.type.startsWith('text/')) {
        const text = await file.text();
        const result = await syncChatData(targetPersonaId, text, connectionName);
        if (result.success) {
          onMessagesSynced?.();
        } else {
          console.error('Error syncing file:', result.error);
        }
      }
    } catch (error) {
      console.error('Error uploading file:', error);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleScreenshotsReady = async (files: File[]) => {
    if (!files || files.length === 0 || !targetPersonaId) return;
    
    // Disable uploads if chat already exists
    if (UPLOADS_DISABLED) {
      setError({
        message: 'Chat already uploaded',
        details: 'This connection already has a chat history. Uploads are disabled to prevent duplicates.',
      });
      setShowScreenshotUpload(false);
      return;
    }

    setIsProcessingScreenshots(true);
    setError(null);
    setParseProgress({ current: 0, total: files.length, status: 'Preparing screenshots...' });
    
    try {
      // Upload screenshots to OCR API
      setParseProgress({ current: 0, total: files.length, status: 'Uploading screenshots...' });
      const formData = new FormData();
      files.forEach((file) => {
        formData.append('screenshots', file);
      });

      setParseProgress({ current: 1, total: files.length, status: 'Extracting messages from screenshots...' });
      const response = await fetch('/api/ocr/extract-messages', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to extract messages');
      }

      const data = await response.json();
      
      if (!data.success || !data.messages || data.messages.length === 0) {
        throw new Error('No messages extracted from screenshots. Please ensure the screenshots contain readable WhatsApp messages.');
      }

      setParseProgress({ 
        current: files.length, 
        total: files.length, 
        status: `Parsing ${data.messages.length} messages...` 
      });

      // Parse and normalize messages
      const parsedMessages = parseWhatsAppOCRMessages(data.messages, connectionName);

      setParseProgress({ 
        current: files.length, 
        total: files.length, 
        status: 'Saving messages to database...' 
      });

      // Sync to database (preserving order)
      const result = await syncChatMessages(targetPersonaId, parsedMessages);

      if (result.error) {
        throw new Error(result.error);
      }

      // Success - close uploader and refresh
      setShowScreenshotUpload(false);
      setParseProgress(null);
      onMessagesSynced?.();
    } catch (error: any) {
      console.error('Error processing screenshots:', error);
      setError({
        message: error.message || 'Failed to extract messages from screenshots',
        details: error.details,
        retry: () => handleScreenshotsReady(files),
      });
      setParseProgress(null);
    } finally {
      setIsProcessingScreenshots(false);
    }
  };

  const handleSend = async () => {
    // Disabled - message sending not available in current version
    if (MESSAGE_SENDING_DISABLED) {
      return;
    }
    
    if (!message.trim() || !targetPersonaId) return;

    const text = message;
    setMessage('');

    try {
      const result = await syncChatData(targetPersonaId, text, connectionName);
      if (result.success) {
        onMessagesSynced?.();
      } else {
        console.error('Error sending message:', result.error);
      }
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  return (
    <div className="p-4 border-t border-[#3D2A1F] space-y-3">
      {/* Screenshot Upload Section */}
      {showScreenshotUpload && (
        <div className="p-4 rounded-lg space-y-3" style={{ backgroundColor: '#26201D', border: '1px solid #3D2A1F' }}>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold" style={{ color: '#E7DEC8' }}>
              Upload WhatsApp Screenshots
            </h3>
            <button
              onClick={() => {
                setShowScreenshotUpload(false);
                setError(null);
                setParseProgress(null);
              }}
              className="p-1 hover:bg-[#3C2A21] rounded transition-colors"
              style={{ color: '#ADA29D' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          
          {/* Progress Indicator */}
          {parseProgress && (
            <ProgressIndicator
              current={parseProgress.current}
              total={parseProgress.total}
              status={parseProgress.status}
            />
          )}
          
          {/* Error Message */}
          {error && (
            <ErrorMessage
              message={error.message}
              details={error.details}
              onRetry={error.retry}
              onDismiss={() => setError(null)}
            />
          )}
          
          <ScreenshotUploader
            onScreenshotsReady={handleScreenshotsReady}
            maxFiles={5}
            isProcessing={isProcessingScreenshots}
          />
        </div>
      )}

      {isPasting && (
        <div className="text-xs flex items-center gap-2" style={{ color: 'rgba(255, 245, 240, 0.6)' }}>
          <FileText className="h-3 w-3" />
          Parsing chat data...
        </div>
      )}
      <div className="flex items-center gap-2 bg-[#26201D] border border-[#3D2A1F] rounded-lg px-4 py-3">
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.csv"
          onChange={handleFileUpload}
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading || !targetPersonaId || UPLOADS_DISABLED}
          className="p-1.5 hover:bg-[#3D2A1F] rounded-lg transition-colors disabled:opacity-50"
          aria-label="Upload text file"
          title={UPLOADS_DISABLED ? 'Chat already uploaded. Uploads are disabled.' : 'Upload text file'}
        >
          {isUploading ? (
            <div className="h-4 w-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          ) : (
            <Upload className="h-4 w-4" style={{ color: 'rgba(255, 245, 240, 0.6)' }} />
          )}
        </button>
        <button
          onClick={() => {
            if (UPLOADS_DISABLED) {
              setError({
                message: 'Chat already uploaded',
                details: 'This connection already has a chat history. Uploads are disabled to prevent duplicates.',
              });
              return;
            }
            setShowScreenshotUpload(!showScreenshotUpload);
          }}
          disabled={isProcessingScreenshots || !targetPersonaId || UPLOADS_DISABLED}
          className="p-1.5 hover:bg-[#3D2A1F] rounded-lg transition-colors disabled:opacity-50"
          aria-label="Upload screenshots"
          title={UPLOADS_DISABLED ? 'Chat already uploaded. Uploads are disabled.' : 'Upload WhatsApp screenshots (up to 5)'}
        >
          <ImageIcon className="h-4 w-4" style={{ color: showScreenshotUpload ? '#14B8A6' : 'rgba(255, 245, 240, 0.6)' }} />
        </button>
        {MESSAGE_SENDING_DISABLED ? (
          <div className="flex-1 text-center py-2">
            <p className="text-xs" style={{ color: 'rgba(255, 245, 240, 0.4)' }}>
              {UPLOADS_DISABLED 
                ? 'Chat already uploaded. Message sending is temporarily disabled.'
                : 'Message sending is temporarily disabled. Upload screenshots or files to import chats.'}
            </p>
          </div>
        ) : (
          <>
            <textarea
              ref={textareaRef}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Ask your coach a question about this chat..."
              className="flex-1 bg-transparent border-none outline-none text-sm resize-none min-h-[20px] max-h-[100px] placeholder:opacity-60"
              style={{
                color: 'rgba(255, 245, 240, 0.87)',
              }}
              rows={1}
            />
            <button
              onClick={handleSend}
              disabled={!message.trim() || !targetPersonaId}
              className="p-1.5 hover:bg-[#3D2A1F] rounded-lg transition-colors disabled:opacity-50"
              aria-label="Ask coach"
            >
              <Sparkles className="h-4 w-4 text-primary" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

