'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { X, FileText } from 'lucide-react';
import { WhatsAppChatBubble } from './whatsapp-chat-bubble';
import { VibeDashboard } from './vibe-dashboard';
import { ChatSkeleton } from './chat-skeleton';
import { ChatInput } from '@/components/dashboard/chat-input';
import { AnalysisModal } from './analysis-modal';
import { generateMessageId } from '@/lib/unique-id';
import { MagicDropzone } from '@/components/dashboard/magic-dropzone';
import { WhoIsWhoStep } from '@/components/dashboard/who-is-who-step';
import { parseWhatsAppChat, ParsedMessage } from '@/lib/whatsapp-chat-parser';

interface ChatViewProps {
  personaId: string;
  persona: {
    id: string;
    name: string;
    gender: string | null;
    goal: string | null;
    relationshipType: string;
    context: string | null;
  } | null;
}

interface Message {
  id: string;
  originalId?: string; // Store original ID for mapping insights
  text: string;
  sender: 'user' | string;
  isFromUser?: boolean; // Explicit flag for user messages
  createdAt: Date;
  signal?: 'red-flag' | 'missed-dive' | null;
  tagType?: 'red-flag' | 'green-flag' | 'opportunity' | 'coaching-note';
  insight?: string;
  missedDiveTopic?: string;
  coachingNote?: {
    insight: string;
    audioUrl?: string;
  };
}

export function ChatView({ personaId, persona }: ChatViewProps) {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isExiting, setIsExiting] = useState(false);
  const [groupedMessages, setGroupedMessages] = useState<Record<string, Message[]>>({});
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const analysisRequestRef = useRef<Promise<any> | null>(null);
  const [showAnalysisModal, setShowAnalysisModal] = useState(false);
  const [allEnginesComplete, setAllEnginesComplete] = useState(false);
  const [analysisStatus, setAnalysisStatus] = useState<{
    engineStatus?: Array<{ name: string; label: string; completed: boolean; inProgress?: boolean }>;
    currentEngine?: string | null;
  }>({});
  const statusPollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  
  // Testing mode features
  const [showPasteOption, setShowPasteOption] = useState(false);
  const [showWhoIsWho, setShowWhoIsWho] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [parsedMessages, setParsedMessages] = useState<ParsedMessage[]>([]);
  const [uniqueSenderNames, setUniqueSenderNames] = useState<string[]>([]);
  const [userSenderName, setUserSenderName] = useState<string | null>(null);
  
  // Check if testing mode is enabled
  const isTestingMode = process.env.NEXT_PUBLIC_ENABLE_TESTING_FEATURES === 'true';

  useEffect(() => {
    if (!persona) {
      setIsLoading(false);
      return;
    }
    
    // Check analysis status first to determine if we need to show modal
    checkAnalysisStatusAndLoad();
  }, [personaId, persona]);

  const checkAnalysisStatusAndLoad = async () => {
    if (!personaId) return;
    
    // If we already know all engines are complete, don't show modal
    if (allEnginesComplete) {
      setShowAnalysisModal(false);
      fetchMessages(true);
      return;
    }
    
    try {
      // Check analysis status
      const statusResponse = await fetch(`/api/analyze/status?targetPersonaId=${personaId}`);
      if (statusResponse.ok) {
        const statusData = await statusResponse.json();
        
        // Check if all engines are complete
        const allComplete = statusData.allEnginesComplete === true;
        setAllEnginesComplete(allComplete);
        
        if (allComplete) {
          // All engines complete - show chat immediately, skip analysis
          setShowAnalysisModal(false);
          fetchMessages(true); // Skip analysis trigger
        } else {
          // Not all engines complete - show modal and trigger analysis
          setShowAnalysisModal(true);
          setAnalysisStatus({
            engineStatus: statusData.engineStatus || [],
            currentEngine: statusData.currentEngine || null,
          });
          
          // Trigger analysis
          fetchMessages(false);
          
          // Start polling for status updates
          startStatusPolling();
        }
      } else {
        // If status check fails, only show modal if we don't know engines are complete
        if (!allEnginesComplete) {
          setShowAnalysisModal(true);
          fetchMessages(false);
          startStatusPolling();
        }
      }
    } catch (error) {
      console.error('Error checking analysis status:', error);
      // On error, only show modal if we don't know engines are complete
      if (!allEnginesComplete) {
        setShowAnalysisModal(true);
        fetchMessages(false);
        startStatusPolling();
      }
    }
  };

  const startStatusPolling = () => {
    // Don't start polling if we already know all engines are complete
    if (allEnginesComplete) {
      return;
    }
    
    // Clear any existing interval
    if (statusPollIntervalRef.current) {
      clearInterval(statusPollIntervalRef.current);
    }
    
    // Poll every 2 seconds
    statusPollIntervalRef.current = setInterval(async () => {
      if (!personaId) return;
      
      // Double-check: if allEnginesComplete is true, stop polling
      if (allEnginesComplete) {
        if (statusPollIntervalRef.current) {
          clearInterval(statusPollIntervalRef.current);
          statusPollIntervalRef.current = null;
        }
        setShowAnalysisModal(false);
        return;
      }
      
      try {
        const statusResponse = await fetch(`/api/analyze/status?targetPersonaId=${personaId}`);
        if (statusResponse.ok) {
          const statusData = await statusResponse.json();
          
          // Update analysis status
          setAnalysisStatus({
            engineStatus: statusData.engineStatus || [],
            currentEngine: statusData.currentEngine || null,
          });
          
          // Check if all engines are now complete
          if (statusData.allEnginesComplete === true) {
            setAllEnginesComplete(true);
            setShowAnalysisModal(false);
            
            // Stop polling
            if (statusPollIntervalRef.current) {
              clearInterval(statusPollIntervalRef.current);
              statusPollIntervalRef.current = null;
            }
            
            // Refresh messages to get latest analysis results
            fetchMessages(true);
          }
        }
      } catch (error) {
        console.error('Error polling analysis status:', error);
      }
    }, 2000);
  };

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      if (statusPollIntervalRef.current) {
        clearInterval(statusPollIntervalRef.current);
      }
    };
  }, []);

  const fetchMessages = async (skipAnalysis: boolean = false) => {
    if (!personaId) return;
    setIsLoading(true);
    try {
      // Fetch messages
      const messagesResponse = await fetch(`/api/messages?targetPersonaId=${personaId}`);
      if (messagesResponse.ok) {
        const messagesData = await messagesResponse.json();
        
        // If all engines are complete, ensure modal is hidden
        if (allEnginesComplete) {
          setShowAnalysisModal(false);
          skipAnalysis = true; // Force skip analysis
        }
        
        // Only trigger analysis if:
        // 1. Not skipping analysis, AND
        // 2. Not all engines are complete (checked via allEnginesComplete state)
        let shouldAnalyze = false;
        
        if (!skipAnalysis && !allEnginesComplete) {
          // Check analysis status to see if we need to analyze
          const statusResponse = await fetch(`/api/analyze/status?targetPersonaId=${personaId}`);
          if (statusResponse.ok) {
            const statusData = await statusResponse.json();
            
            // Update allEnginesComplete state if it changed
            if (statusData.allEnginesComplete === true) {
              setAllEnginesComplete(true);
              setShowAnalysisModal(false);
            }
            
            // Only analyze if not all engines are complete
            if (!statusData.allEnginesComplete) {
              shouldAnalyze = true;
            }
          } else {
            // If status check fails, only assume we need analysis if engines aren't complete
            if (!allEnginesComplete) {
              shouldAnalyze = true;
            }
          }
        }
        
        // Fetch analysis to get coaching notes and signals (only if needed and not skipped)
        let analysisResponse: Response | null = null;
        if (shouldAnalyze) {
          // Deduplicate: if there's already a request in progress, wait for it
          if (analysisRequestRef.current) {
            try {
              await analysisRequestRef.current;
            } catch (e) {
              // Ignore errors from previous request
            }
          }
          
          // Create new request
          const analysisPromise = fetch('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ targetPersonaId: personaId }),
          });
          
          analysisRequestRef.current = analysisPromise;
          analysisResponse = await analysisPromise;
          analysisRequestRef.current = null;
        } else {
          // Analysis is complete or skipped, just fetch the results without triggering new analysis
          analysisResponse = await fetch('/api/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ targetPersonaId: personaId, forceRefresh: false }),
          });
        }
        
        let coachingNotesMap = new Map<string, { insight: string; audioUrl?: string }>();
        let signalsMap = new Map<string, 'red-flag' | 'missed-dive' | null>();
        let tagTypeMap = new Map<string, 'red-flag' | 'green-flag' | 'opportunity' | 'coaching-note'>();
        let insightMap = new Map<string, string>();
        let audioUrlMap = new Map<string, string>(); // Store audio URLs for all tag types
        
        if (analysisResponse && analysisResponse.ok) {
          const analysisData = await analysisResponse.json();
          
          // Use taggedMessages array which has correct messageId mappings
          if (analysisData.taggedMessages && Array.isArray(analysisData.taggedMessages)) {
            analysisData.taggedMessages.forEach((tagged: any) => {
              if (tagged.messageId) {
                const messageId = tagged.messageId;
                // Set tagType even if insight is missing (so icon shows)
                if (tagged.tagType) {
                  tagTypeMap.set(messageId, tagged.tagType);
                  
                  // Set signal for red flags and opportunities
                  if (tagged.tagType === 'red-flag') {
                    signalsMap.set(messageId, 'red-flag');
                  } else if (tagged.tagType === 'opportunity') {
                    signalsMap.set(messageId, 'missed-dive');
                  }
                  
                  // Set insight if available
                  if (tagged.insight && tagged.insight.trim() !== '') {
                    insightMap.set(messageId, tagged.insight);
                  }
                  
                  // Store audio URL for all tag types
                  if (tagged.audioUrl) {
                    audioUrlMap.set(messageId, tagged.audioUrl);
                  }
                  
                  // Set coaching note if it's a coaching note
                  if (tagged.tagType === 'coaching-note') {
                    coachingNotesMap.set(messageId, {
                      insight: tagged.insight || 'Coaching note available',
                      audioUrl: tagged.audioUrl,
                    });
                  }
                }
              }
            });
          }
          
          // Fallback: Also map from individual arrays if taggedMessages is not available
          // Map coaching notes
          (analysisData.coachingNotes || []).forEach((note: any) => {
            // Try to find message by the mapped ID from the API response
            const mappedId = note.messageId; // This should already be the actual message ID from API
            if (mappedId && !insightMap.has(mappedId)) {
              coachingNotesMap.set(mappedId, {
                insight: note.insight,
                audioUrl: note.audioUrl,
              });
              tagTypeMap.set(mappedId, 'coaching-note');
              insightMap.set(mappedId, note.insight || 'Coaching note');
            }
          });
          
          // Map signals (red flags, missed opportunities)
          (analysisData.redFlags || []).forEach((flag: any) => {
            const mappedId = flag.messageId; // Should be actual message ID
            if (mappedId && !insightMap.has(mappedId)) {
              signalsMap.set(mappedId, 'red-flag');
              tagTypeMap.set(mappedId, 'red-flag');
              insightMap.set(mappedId, flag.reason || 'Red flag detected');
            }
          });
          
          (analysisData.missedOpportunities || []).forEach((opp: any) => {
            const mappedId = opp.messageId; // Should be actual message ID
            if (mappedId && !insightMap.has(mappedId)) {
              signalsMap.set(mappedId, 'missed-dive');
              tagTypeMap.set(mappedId, 'opportunity');
              insightMap.set(mappedId, opp.suggestion || 'Missed opportunity');
            }
          });

          // Map green flags
          (analysisData.greenFlags || []).forEach((flag: any) => {
            const mappedId = flag.messageId; // Should be actual message ID
            if (mappedId && !insightMap.has(mappedId)) {
              tagTypeMap.set(mappedId, 'green-flag');
              insightMap.set(mappedId, flag.reason || 'Green flag detected');
            }
          });
        }
        
        const mappedMessages = (messagesData.messages || []).map((msg: any, index: number) => {
          // Ensure every message has a unique, non-empty ID using our generator
          const originalId = msg.id && msg.id.trim() !== '' ? msg.id : null;
          const messageId = originalId || generateMessageId(personaId, index);
          
          // Extract metadata insights first (source of truth from database)
          let metadataInsight: string | undefined;
          let metadataTagType: 'red-flag' | 'green-flag' | 'opportunity' | 'coaching-note' | undefined;
          let metadataTopic: string | undefined;
          
          if (msg.metadata) {
            try {
              const parsedMetadata = typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata;
              // Extract insight based on tagType
              if (parsedMetadata.tagType === 'green-flag') {
                metadataInsight = parsedMetadata.reason || parsedMetadata.insight || '';
                metadataTagType = 'green-flag';
              } else if (parsedMetadata.tagType === 'coaching-note') {
                metadataInsight = parsedMetadata.insight || parsedMetadata.reason || '';
                metadataTagType = 'coaching-note';
              } else if (parsedMetadata.tagType === 'opportunity') {
                metadataInsight = parsedMetadata.suggestion || parsedMetadata.insight || '';
                metadataTopic = parsedMetadata.topic;
                metadataTagType = 'opportunity';
              } else if (parsedMetadata.tagType === 'red-flag') {
                metadataInsight = parsedMetadata.reason || parsedMetadata.insight || '';
                metadataTagType = 'red-flag';
              } else {
                // Fallback for old metadata format
                metadataInsight = parsedMetadata.suggestion || parsedMetadata.reason || parsedMetadata.insight || '';
                metadataTopic = parsedMetadata.topic;
                // Try to infer tagType from signal if available
                if (msg.signal === 'red-flag') {
                  metadataTagType = 'red-flag';
                } else if (msg.signal === 'missed-dive') {
                  metadataTagType = 'opportunity';
                }
              }
            } catch (e) {
              console.error('Error parsing metadata:', e, { messageId: msg.id, metadata: msg.metadata });
            }
          }
          
          // Get signal from database or analysis
          const signal = originalId 
            ? (signalsMap.get(originalId) || signalsMap.get(messageId) || signalsMap.get(msg.id) || msg.signal || null)
            : (signalsMap.get(messageId) || signalsMap.get(msg.id) || msg.signal || null);
          
          // Map signal to tagType if not already set
          // Priority: signal > metadata tagType > analysis API (signals are set by engines and should be respected)
          let tagType = originalId 
            ? (tagTypeMap.get(originalId) || tagTypeMap.get(messageId) || tagTypeMap.get(msg.id))
            : (tagTypeMap.get(messageId) || tagTypeMap.get(msg.id));
          
          // Priority: signal > metadata tagType (signals are set by engines and should be respected)
          // Only use metadata tagType if signal doesn't exist
          if (signal) {
            if (signal === 'red-flag') {
              tagType = 'red-flag';
            } else if (signal === 'missed-dive') {
              tagType = 'opportunity';
            }
          } else if (metadataTagType) {
            // Only use metadata tagType if no signal exists
            tagType = metadataTagType;
          }
          
          // Get insight - prioritize metadata (database) over analysis API
          const analysisInsight = originalId 
            ? (insightMap.get(originalId) || insightMap.get(messageId) || insightMap.get(msg.id))
            : (insightMap.get(messageId) || insightMap.get(msg.id));
          
          // CRITICAL: Always use metadataInsight if available (it's the source of truth from database)
          // Only fall back to analysisInsight if metadataInsight is not available
          const insight = metadataInsight || analysisInsight || '';
          
          // Get audio URL for this message (for all tag types)
          const audioUrl = originalId 
            ? (audioUrlMap.get(originalId) || audioUrlMap.get(messageId) || audioUrlMap.get(msg.id))
            : (audioUrlMap.get(messageId) || audioUrlMap.get(msg.id));
          
          const coachingNote = originalId 
            ? (coachingNotesMap.get(originalId) || coachingNotesMap.get(messageId) || coachingNotesMap.get(msg.id))
            : (coachingNotesMap.get(messageId) || coachingNotesMap.get(msg.id));
          
          // If metadata indicates this is a coaching note, extract it
          let finalCoachingNote = coachingNote;
          if (!finalCoachingNote && metadataTagType === 'coaching-note' && metadataInsight) {
            try {
              const parsedMetadata = typeof msg.metadata === 'string' ? JSON.parse(msg.metadata) : msg.metadata;
              finalCoachingNote = {
                insight: metadataInsight,
                // Support both audioScript (from database) and audioUrl (from analysis API)
                audioUrl: parsedMetadata.audioUrl || parsedMetadata.audioScript || audioUrl,
              };
            } catch (e) {
              // Fallback
              finalCoachingNote = { insight: metadataInsight };
            }
          }
          
          // If we have audioUrl but no coachingNote, create one
          if (!finalCoachingNote && audioUrl && insight && tagType === 'coaching-note') {
            finalCoachingNote = { insight, audioUrl };
          }
          
          // Debug logging - catch cases where metadata exists but insight is empty
          if (msg.metadata && !insight && metadataTagType) {
            console.warn('Message has metadata but no insight extracted:', {
              messageId: msg.id,
              metadataTagType,
              metadataInsight,
              analysisInsight,
              hasMetadata: !!msg.metadata,
            });
          }
          
          // Debug logging for signals without insights
          if (signal && !insight) {
            console.log('Signal found but no insight:', { messageId, originalId, signal, tagType, msgId: msg.id, hasMetadata: !!msg.metadata });
          }
          
          return {
            id: messageId,
            originalId: originalId || undefined, // Store original ID for reference
            text: msg.text || '',
            sender: msg.sender === 'user' ? 'user' : 'other',
            isFromUser: msg.isFromUser ?? (msg.sender === 'user'), // Use isFromUser flag if available
            createdAt: new Date(msg.createdAt || Date.now()),
            signal,
            tagType,
            insight, // Prioritize metadata insights over analysis
            missedDiveTopic: metadataTopic,
            coachingNote: finalCoachingNote,
          };
        });
        setMessages(mappedMessages);
        groupMessagesByDate(mappedMessages);
      }
    } catch (error) {
      console.error('Error fetching messages:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const groupMessagesByDate = (msgs: Message[]) => {
    // First, ensure messages are sorted by createdAt to maintain exact order
    const sortedMsgs = [...msgs].sort((a, b) => {
      if (a.createdAt && b.createdAt) {
        return a.createdAt.getTime() - b.createdAt.getTime();
      }
      if (a.createdAt) return -1;
      if (b.createdAt) return 1;
      return 0;
    });
    
    const groups: Record<string, Message[]> = {};
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    sortedMsgs.forEach((msg, index) => {
      const msgDate = new Date(msg.createdAt);
      const msgDay = new Date(msgDate.getFullYear(), msgDate.getMonth(), msgDate.getDate());
      
      let dateKey: string;
      if (msgDay.getTime() === today.getTime()) {
        dateKey = 'Today';
      } else if (msgDay.getTime() === yesterday.getTime()) {
        dateKey = 'Yesterday';
      } else {
        dateKey = msgDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
      }

      // Ensure dateKey is never empty or undefined
      if (!dateKey || dateKey.trim() === '' || dateKey === 'Invalid Date') {
        dateKey = `Date-${index}`;
      }

      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(msg);
    });

    setGroupedMessages(groups);
  };

  const handleClose = () => {
    setIsExiting(true);
    // Zoom-out animation before returning to dashboard
    setTimeout(() => {
      router.push('/dashboard');
    }, 300);
  };

  const handleClearHistory = async () => {
    if (!personaId || !persona) return;
    
    if (!confirm(`Are you sure you want to clear all messages for "${persona.name}"? This will permanently delete all messages and analysis history. You can re-upload the chat after clearing.`)) {
      return;
    }

    try {
      const response = await fetch(`/api/messages/clear?targetPersonaId=${personaId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        // Clear messages from state
        setMessages([]);
        setGroupedMessages({});
        // Refresh to show empty state
        fetchMessages(true);
        // Show paste option if in testing mode
        if (isTestingMode) {
          setShowPasteOption(true);
        }
        alert('Chat history cleared successfully. You can now re-upload the chat with correct identities.');
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to clear history. Please try again.');
      }
    } catch (error) {
      console.error('Error clearing history:', error);
      alert('Failed to clear history. Please try again.');
    }
  };

  const handleTextPaste = (text: string) => {
    setPastedText(text);
    try {
      const parsed = parseWhatsAppChat(text, userSenderName || 'user');
      setParsedMessages(parsed);
      
      // Extract unique sender names
      const senders = new Set<string>();
      parsed.forEach(msg => {
        if (msg.sender && msg.sender !== 'user') {
          senders.add(msg.sender);
        }
      });
      const uniqueSenders = Array.from(senders);
      setUniqueSenderNames(uniqueSenders);
      
      // If we have multiple senders and no user sender name set, show who-is-who step
      if (uniqueSenders.length > 0 && !userSenderName) {
        setShowWhoIsWho(true);
      } else {
        // Proceed to sync messages
        handleSyncMessages();
      }
    } catch (error) {
      console.error('Error parsing pasted text:', error);
      alert('Failed to parse chat. Please ensure it\'s in WhatsApp export format.');
    }
  };

  const handleWhoIsWhoComplete = (selectedUserSender: string) => {
    setUserSenderName(selectedUserSender);
    setShowWhoIsWho(false);
    // Re-parse with correct user sender
    if (pastedText) {
      const parsed = parseWhatsAppChat(pastedText, selectedUserSender);
      setParsedMessages(parsed);
      handleSyncMessages();
    }
  };

  const handleSyncMessages = async () => {
    if (!personaId || !parsedMessages.length) return;
    
    try {
      const response = await fetch('/api/messages/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetPersonaId: personaId,
          messages: parsedMessages.map(msg => ({
            text: msg.text,
            sender: msg.sender,
            timestamp: msg.timestamp,
            isFromUser: msg.sender === (userSenderName || 'user'),
          })),
        }),
      });

      if (response.ok) {
        setShowPasteOption(false);
        setPastedText('');
        setParsedMessages([]);
        setUniqueSenderNames([]);
        setUserSenderName(null);
        // Refresh messages
        fetchMessages(true);
      } else {
        const error = await response.json();
        alert(error.error || 'Failed to sync messages. Please try again.');
      }
    } catch (error) {
      console.error('Error syncing messages:', error);
      alert('Failed to sync messages. Please try again.');
    }
  };

  const handleMessagesSynced = () => {
    // Immediately fetch messages to show them as they're pasted
    fetchMessages(true); // Skip analysis to show messages faster
  };

  const handleTagClick = (tagType: string, messageId: string) => {
    if (!messageId || messageId.trim() === '') {
      console.warn('handleTagClick: messageId is empty');
      return;
    }
    
    // Use requestAnimationFrame to ensure DOM is ready, then scroll
    requestAnimationFrame(() => {
      const messageElement = document.getElementById(`message-${messageId}`);
      if (messageElement) {
        // Scroll to message with smooth behavior
        messageElement.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        
        // Highlight the message
        setHighlightedMessageId(messageId);
        setTimeout(() => {
          setHighlightedMessageId(null);
        }, 3000);
      } else {
        // If element not found, try again after a short delay
        setTimeout(() => {
          const retryElement = document.getElementById(`message-${messageId}`);
          if (retryElement) {
            retryElement.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
            setHighlightedMessageId(messageId);
            setTimeout(() => {
              setHighlightedMessageId(null);
            }, 3000);
          }
        }, 200);
      }
    });
  };

  if (isLoading) {
    return <ChatSkeleton />;
  }

  if (!persona) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#1A120B]">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center space-y-4 max-w-md px-6"
        >
          <h2 className="text-2xl font-semibold" style={{ color: '#E7DEC8' }}>
            Echo lost in the coffee...
          </h2>
          <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
            This connection doesn't exist or you don't have access to it.
          </p>
          <button
            onClick={() => router.push('/dashboard')}
            className="px-6 py-3 rounded-lg font-medium transition-colors"
            style={{
              backgroundColor: '#14B8A6',
              color: '#1A120B',
            }}
          >
            Let's head back
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <>
      {/* Full-Screen Analysis Modal */}
      <AnalysisModal
        isVisible={showAnalysisModal && !allEnginesComplete}
        engineStatus={analysisStatus.engineStatus}
        currentEngine={analysisStatus.currentEngine || null}
      />
      
      <AnimatePresence>
        {!isExiting && !showAnalysisModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="h-screen w-screen flex bg-[#1A120B] overflow-hidden max-w-full"
          >
          {/* Header Buttons */}
          <div className="absolute top-4 left-4 z-50 flex gap-2">
            <button
              onClick={handleClose}
              className="p-2 rounded-lg hover:bg-[#3C2A21] transition-colors"
              style={{ color: '#E7DEC8' }}
              aria-label="Close chat"
            >
              <X className="h-5 w-5" />
            </button>
            {isTestingMode && (
              <button
                onClick={() => setShowPasteOption(!showPasteOption)}
                className="p-2 rounded-lg hover:bg-[#3C2A21] transition-colors"
                style={{ color: '#E7DEC8' }}
                aria-label="Paste chat for testing"
                title="Paste chat text for testing (testing mode only)"
              >
                <FileText className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Main Chat Area (Left) */}
          <div className="flex-1 flex flex-col overflow-hidden min-w-0">
            {/* Paste Option (Testing Mode) */}
            {isTestingMode && showPasteOption && (
              <div className="p-4 border-b border-[#3C2A21]">
                <MagicDropzone
                  onTextPaste={handleTextPaste}
                  connectionName={persona?.name}
                  isParsing={false}
                />
              </div>
            )}
            
            {/* Who Is Who Step (Testing Mode) */}
            {isTestingMode && showWhoIsWho && (
              <div className="p-4 border-b border-[#3C2A21]">
                <WhoIsWhoStep
                  uniqueSenderNames={uniqueSenderNames}
                  onSelect={handleWhoIsWhoComplete}
                  onSkip={() => {
                    setShowWhoIsWho(false);
                    handleSyncMessages();
                  }}
                />
              </div>
            )}
            
            {/* Analysis Stepper - Show during analysis */}
            {/* Chat Messages */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-6 space-y-4">
              {messages.length === 0 ? (
                <div className="flex items-center justify-center h-full">
                  <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                    {isTestingMode && showPasteOption 
                      ? 'Paste your chat text above...'
                      : 'Start a conversation or paste a chat...'}
                  </p>
                </div>
              ) : (
                Object.entries(groupedMessages).map(([dateKey, dateMessages], dateIdx) => {
                  // Ensure dateKey is never empty
                  const safeDateKey = dateKey || `date-${dateIdx}`;
                  return (
                  <div key={safeDateKey} className="space-y-4">
                    {/* Date Separator */}
                    <div className="flex items-center justify-center py-2">
                      <div
                        className="px-3 py-1 rounded-full text-xs"
                        style={{
                          backgroundColor: '#3C2A21',
                          color: 'rgba(231, 222, 200, 0.6)',
                        }}
                      >
                        {safeDateKey}
                      </div>
                    </div>

                    {/* Messages for this date */}
                    {dateMessages.map((msg, idx) => {
                      const prevMsg = idx > 0 ? dateMessages[idx - 1] : null;
                      const nextMsg = idx < dateMessages.length - 1 ? dateMessages[idx + 1] : null;
                      // Use isFromUser flag to determine if messages are from the same sender
                      const msgIsFromUser = msg.isFromUser ?? (msg.sender === 'user');
                      const nextMsgIsFromUser = nextMsg ? (nextMsg.isFromUser ?? (nextMsg.sender === 'user')) : null;
                      const showTail = !nextMsg || nextMsgIsFromUser !== msgIsFromUser;
                      
                      // Use composite key to ensure uniqueness (id + timestamp + date index + message index)
                      // Ensure msg.id is never empty or undefined
                      const msgId = msg.id && msg.id.trim() !== '' ? msg.id : `msg-${dateIdx}-${idx}`;
                      const timestamp = msg.createdAt?.getTime() || Date.now();
                      const uniqueKey = `${msgId}-${timestamp}-${dateIdx}-${idx}`;
                      return (
                        <WhatsAppChatBubble
                          key={uniqueKey}
                          message={msg}
                          personaName={persona?.name}
                          showTail={showTail}
                          isConsecutive={prevMsg ? (prevMsg.isFromUser ?? (prevMsg.sender === 'user')) === msgIsFromUser : false}
                          isHighlighted={highlightedMessageId === msg.id}
                        />
                      );
                    })}
                  </div>
                  );
                })
              )}
            </div>

            {/* Chat Input */}
            <div className="border-t border-[#3C2A21] p-4">
              <ChatInput
                targetPersonaId={personaId}
                onMessagesSynced={handleMessagesSynced}
                connectionName={persona?.name}
                hasMessages={messages.length > 0}
              />
            </div>
          </div>

          {/* Vibe Dashboard (Right) */}
          <VibeDashboard
            personaId={personaId}
            personaName={persona.name}
            goal={persona.goal}
            messages={messages}
            onTagClick={handleTagClick}
            onAnalysisRefresh={() => fetchMessages(true)} // Skip analysis to avoid loop
          />
        </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

