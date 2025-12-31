'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { User } from 'lucide-react';

interface WhoIsWhoStepProps {
  senderNames: string[]; // All unique sender names found in chat
  onSelect: (userSenderName: string) => void; // Callback with the sender name that is the user
}

export function WhoIsWhoStep({
  senderNames,
  onSelect,
}: WhoIsWhoStepProps) {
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
        <User className="h-8 w-8 mx-auto" style={{ color: '#E7DEC8' }} />
        <h3 className="text-lg font-semibold" style={{ color: '#E7DEC8' }}>
          Who is Who?
        </h3>
        <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
          We found these names in your chat. Which one is YOU?
        </p>
      </div>

      <div className="flex flex-wrap gap-3 justify-center">
        {senderNames.map((senderName) => (
          <button
            key={senderName}
            onClick={() => handleSelect(senderName)}
            className={`px-6 py-3 rounded-lg font-medium transition-all ${
              selectedName === senderName ? 'ring-2 ring-[#14B8A6]' : ''
            }`}
            style={{
              backgroundColor: selectedName === senderName ? '#14B8A6' : '#26201D',
              color: selectedName === senderName ? '#1A120B' : '#E8E3DF',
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
