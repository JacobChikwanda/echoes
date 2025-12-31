'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { MessageCircle } from 'lucide-react';

interface BubbleClaimStepProps {
  senderNames: string[]; // All unique sender names found in chat
  onSelect: (userSenderName: string) => void; // Callback with the sender name that is the user
}

export function BubbleClaimStep({
  senderNames,
  onSelect,
}: BubbleClaimStepProps) {
  const [selectedName, setSelectedName] = useState<string | null>(null);

  const handleSelect = (senderName: string) => {
    setSelectedName(senderName);
    onSelect(senderName);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="text-center space-y-2">
        <MessageCircle className="h-8 w-8 mx-auto" style={{ color: '#E7DEC8' }} />
        <h3 className="text-lg font-semibold" style={{ color: '#E7DEC8' }}>
          Which one is you?
        </h3>
        <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
          We found {senderNames.length === 2 
            ? `${senderNames[0]} and ${senderNames[1]}`
            : senderNames.join(', ')
          } in your chat.
        </p>
      </div>

      <div className="space-y-3">
        {senderNames.map((senderName) => (
          <button
            key={senderName}
            onClick={() => handleSelect(senderName)}
            className={`w-full px-4 py-3 rounded-lg font-medium transition-all text-left ${
              selectedName === senderName ? 'ring-2 ring-[#14B8A6]' : ''
            }`}
            style={{
              backgroundColor: selectedName === senderName ? '#14B8A6' : '#3C2A21',
              color: selectedName === senderName ? '#1A120B' : '#E7DEC8',
              border: '1px solid #3C2A21',
            }}
          >
            {senderName}
          </button>
        ))}
      </div>
    </motion.div>
  );
}

