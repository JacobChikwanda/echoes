'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MagicDropzone } from './magic-dropzone';
import { WhoIsWhoStep } from './who-is-who-step';
import { GoalSelection, ConnectionGoal } from './goal-selection';
import { ConnectionStepper } from './connection-stepper';
import { NameInputStep } from './name-input-step';
import { parseWhatsAppChat, ParsedMessage } from '@/lib/whatsapp-chat-parser';
import { useDashboardStore } from '@/store/dashboard-store';

interface AddConnectionModalV2Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

type Step = 'name' | 'dropzone' | 'who-is-who' | 'goal' | 'processing' | 'insight';

export function AddConnectionModalV2({
  open,
  onOpenChange,
  onSuccess,
}: AddConnectionModalV2Props) {
  const [step, setStep] = useState<Step>('name');
  const [rawText, setRawText] = useState('');
  const [parsedMessages, setParsedMessages] = useState<ParsedMessage[]>([]);
  const [uniqueSenderNames, setUniqueSenderNames] = useState<string[]>([]);
  const [userSenderName, setUserSenderName] = useState<string | null>(null); // The sender name that is the user
  const [userProfileName, setUserProfileName] = useState<string | null>(null); // From user profile
  const [needsWhoIsWho, setNeedsWhoIsWho] = useState(false);
  const [name, setName] = useState('');
  const [selectedGoal, setSelectedGoal] = useState<ConnectionGoal | null>(null);
  const { setActivePersonaId } = useDashboardStore();

  const getStepNumber = () => {
    switch (step) {
      case 'name': return 1;
      case 'dropzone': return 2;
      case 'who-is-who': return 3;
      case 'goal': return 4;
      default: return 1;
    }
  };

  // Fetch user profile name on mount
  useEffect(() => {
    fetch('/api/profile/current')
      .then(res => res.json())
      .then(data => {
        if (data.profile?.name) {
          setUserProfileName(data.profile.name);
        }
      })
      .catch(err => console.error('Error fetching profile:', err));
  }, []);

  const getStepLabels = () => {
    if (needsWhoIsWho) {
      return ['Name', 'Paste', 'Who is Who?', 'Goal'];
    } else {
      return ['Name', 'Paste', 'Goal'];
    }
  };

  const handleTextPaste = async (text: string) => {
    if (!name.trim()) {
      // Shouldn't happen, but safety check
      return;
    }

    setRawText(text);
    setIsParsing(true);

    try {
      // Extract unique sender names using regex
      const WHATSAPP_MESSAGE_REGEX = /^\[(\d{1,2}\/\d{1,2}),\s(\d{1,2}:\d{2}\s(?:AM|PM))\]\s([^:]+):\s(.*)$/;
      const lines = text.split('\n');
      const senderNamesSet = new Set<string>();
      
      for (const line of lines) {
        const trimmed = line.trim();
        const match = trimmed.match(WHATSAPP_MESSAGE_REGEX);
        if (match) {
          const senderName = match[3].trim();
          senderNamesSet.add(senderName);
        }
      }
      
      const uniqueSenders = Array.from(senderNamesSet);
      setUniqueSenderNames(uniqueSenders);

      // Always show "Who is Who" step if there are 2+ senders
      // User MUST select their name before proceeding
      if (uniqueSenders.length >= 2) {
        setNeedsWhoIsWho(true);
        setStep('who-is-who');
        // Don't parse yet - wait for user to select their name
        setIsParsing(false);
        return;
      } else if (uniqueSenders.length === 1) {
        // Only one sender found - assume it's the target, user is not in chat
        setUserSenderName(null);
        setNeedsWhoIsWho(false);
        // Parse with empty userAlias (all messages will be isFromUser: false)
        const parsed = parseWhatsAppChat(text, '');
        if (parsed.length === 0) {
          alert('Could not parse this chat format. Please ensure it\'s a WhatsApp export in the format: [MM/DD, HH:MM AM/PM] Sender: message');
          setIsParsing(false);
          return;
        }
        setParsedMessages(parsed);
        setStep('goal');
      } else {
        alert('Could not find any messages in this format. Please ensure it\'s a WhatsApp export in the format: [MM/DD, HH:MM AM/PM] Sender: message');
        setIsParsing(false);
        return;
      }
    } catch (error) {
      console.error('Error parsing chat:', error);
      alert('Error parsing chat. Please check the format and try again.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleWhoIsWho = async (selectedUserSenderName: string) => {
    if (!rawText || !selectedUserSenderName) {
      return;
    }
    
    setUserSenderName(selectedUserSenderName);
    setIsParsing(true);
    
    try {
      // Now parse with the selected userAlias
      const parsed = parseWhatsAppChat(rawText, selectedUserSenderName);
      
      if (parsed.length === 0) {
        alert('Could not parse this chat format. Please ensure it\'s a WhatsApp export in the format: [MM/DD, HH:MM AM/PM] Sender: message');
        setIsParsing(false);
        return;
      }
      
      setParsedMessages(parsed);
      setStep('goal');
    } catch (error) {
      console.error('Error parsing chat:', error);
      alert('Error parsing chat. Please check the format and try again.');
    } finally {
      setIsParsing(false);
    }
  };

  const [isCreating, setIsCreating] = useState(false);
  const [isParsing, setIsParsing] = useState(false);

  const handleGoalSelect = (goal: ConnectionGoal) => {
    // Set immediately for instant visual feedback
    setSelectedGoal(goal);
  };

  const handleContinue = async () => {
    if (!selectedGoal || !parsedMessages.length || !name.trim()) return;
    
    // Start creating connection
    handleStartEchoing(name.trim(), 'Male', selectedGoal).catch((err) => {
      console.error('Error creating connection:', err);
    });
  };

  const handleStartEchoing = async (finalName: string, gender: 'Male' | 'Female', goal: ConnectionGoal) => {
    if (!parsedMessages.length || !finalName.trim() || !goal) return;

    setIsCreating(true);
    try {
      // Build identity mapping: { "Jacob": "user", "Royce": "target" }
      // Also save user_alias and target_alias
      const identityMapping: Record<string, string> = {};
      let userAlias: string | null = null;
      let targetAlias: string | null = null;
      
      uniqueSenderNames.forEach(senderName => {
        if (senderName === userSenderName) {
          identityMapping[senderName] = 'user';
          userAlias = senderName;
        } else {
          identityMapping[senderName] = 'target';
          targetAlias = senderName;
        }
      });

      // Add user_alias and target_alias to identity mapping
      const enhancedMapping = {
        ...identityMapping,
        user_alias: userAlias,
        target_alias: targetAlias,
      };

      // Create the persona with goal and identity mapping
      const response = await fetch('/api/personas/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: finalName.trim(),
          relationshipType: 'Friend', // Default, could be inferred
          gender,
          goal: goal,
          userIdentityMapping: enhancedMapping,
        }),
      });

      if (!response.ok) throw new Error('Failed to create connection');

      const data = await response.json();
      
      // Navigate immediately - sync messages and analyze in background
      if (data.persona?.id) {
        setActivePersonaId(data.persona.id);
        
        // Convert parsed messages to sync format with isFromUser flag
        // Ensure messages are sorted chronologically
        const sortedMessages = [...parsedMessages].sort((a, b) => 
          a.timestamp.getTime() - b.timestamp.getTime()
        );
        
        const messagesToSync = sortedMessages.map(msg => {
          // Ensure isFromUser is correctly set based on userAlias
          // Double-check: if senderName matches userSenderName, it's from user
          const isFromUser = msg.senderName.trim().toLowerCase() === (userSenderName || '').trim().toLowerCase();
          
          return {
            text: msg.text, // Already clean, no metadata prefix
            sender: isFromUser ? 'user' : finalName.trim(), // Use 'user' or target name
            isFromUser: isFromUser, // CRITICAL: Use the verified isFromUser flag
            timestamp: msg.timestamp, // Use actual WhatsApp timestamp
          };
        });
        
        // Sync messages and wait for completion before triggering analysis
        if (messagesToSync.length > 0) {
          try {
            const syncResponse = await fetch('/api/messages/sync', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                targetPersonaId: data.persona.id,
                messages: messagesToSync,
              }),
            });
            
            if (!syncResponse.ok) {
              throw new Error('Failed to sync messages');
            }
            
            // Trigger analysis after successful sync
            fetch('/api/analyze', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ targetPersonaId: data.persona.id }),
            }).catch((err) => {
              console.error('Error analyzing messages:', err);
            });
          } catch (err) {
            console.error('Error syncing messages:', err);
          }
        }
        
        // Navigate to full-screen chat view immediately
        window.location.href = `/chat/${data.persona.id}`;
      } else {
        // Reset and close if no persona
        reset();
        onOpenChange(false);
        onSuccess();
      }
    } catch (error) {
      console.error('Error creating connection:', error);
      alert('Failed to create connection. Please try again.');
      setIsCreating(false);
    }
  };

  const reset = () => {
    setStep('name');
    setRawText('');
    setParsedMessages([]);
    setUniqueSenderNames([]);
    setUserSenderName(null);
    setNeedsWhoIsWho(false);
    setName('');
    setSelectedGoal(null);
  };

  // Don't reset state when going back - only reset when closing modal
  const handleBack = () => {
    // Preserve all state, just change step
    switch (step) {
      case 'dropzone':
        setStep('name');
        break;
      case 'who-is-who':
        setStep('dropzone');
        break;
      case 'goal':
        if (needsWhoIsWho) {
          setStep('who-is-who');
        } else {
          setStep('dropzone');
        }
        break;
      default:
        break;
    }
  };

  const handleClose = (open: boolean) => {
    if (!open) {
      reset();
    }
    onOpenChange(open);
  };

  const canGoBack = () => {
    return step !== 'name';
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="max-w-2xl h-[85vh] overflow-hidden flex flex-col p-0 w-[calc(100vw-2rem)]"
        style={{
          backgroundColor: '#1A120B',
          borderColor: '#3C2A21',
        }}
      >
        <DialogHeader className="shrink-0 px-6 pt-6 pb-4">
          <div className="flex items-center gap-4">
            {canGoBack() && (
              <button
                onClick={handleBack}
                className="p-2 rounded-lg hover:bg-[#3C2A21] transition-colors"
                style={{ color: '#E7DEC8' }}
                aria-label="Go back"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <DialogTitle style={{ color: '#E7DEC8' }}>Add Connection</DialogTitle>
          </div>
        </DialogHeader>

        {/* Stepper */}
        {step !== 'name' && (
          <div className="px-6 pb-4 shrink-0">
            <ConnectionStepper
              currentStep={getStepNumber()}
              totalSteps={needsWhoIsWho ? 4 : 3}
              stepLabels={getStepLabels()}
            />
          </div>
        )}

        <div className="flex-1 overflow-hidden px-6 pb-6 flex flex-col min-w-0">
          <div className="flex-1 overflow-y-auto overflow-x-hidden min-w-0">
            <AnimatePresence mode="wait">
            {step === 'name' && (
              <motion.div
                key="name"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
              >
                <NameInputStep
                  name={name}
                  onNameChange={setName}
                  onNext={() => setStep('dropzone')}
                />
              </motion.div>
            )}

            {step === 'dropzone' && (
              <motion.div
                key="dropzone"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
              >
                <MagicDropzone
                  onTextPaste={handleTextPaste}
                  connectionName={name}
                  isParsing={isParsing}
                />
              </motion.div>
            )}

            {step === 'who-is-who' && uniqueSenderNames.length > 0 && (
              <motion.div
                key="who-is-who"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
              >
                <WhoIsWhoStep
                  senderNames={uniqueSenderNames}
                  onSelect={handleWhoIsWho}
                />
              </motion.div>
            )}

            {step === 'goal' && (
              <motion.div
                key="goal"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="h-full flex flex-col"
              >
                {isCreating ? (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center space-y-4">
                      <Loader2 className="h-8 w-8 animate-spin mx-auto" style={{ color: '#14B8A6' }} />
                      <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                        Creating connection...
                      </p>
                    </div>
                  </div>
                ) : (
                  <GoalSelection
                    selectedGoal={selectedGoal}
                    onSelectGoal={handleGoalSelect}
                    onContinue={handleContinue}
                    connectionName={name}
                  />
                )}
              </motion.div>
            )}

            </AnimatePresence>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

