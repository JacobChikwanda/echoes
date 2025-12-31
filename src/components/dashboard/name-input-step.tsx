'use client';

import { motion } from 'framer-motion';
import { User } from 'lucide-react';
import { Input } from '@/components/ui/input';

interface NameInputStepProps {
  name: string;
  onNameChange: (name: string) => void;
  onNext: () => void;
}

export function NameInputStep({ name, onNameChange, onNext }: NameInputStepProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onNext();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="text-center space-y-2">
        <User className="h-12 w-12 mx-auto" style={{ color: '#14B8A6' }} />
        <h3 className="text-xl font-semibold" style={{ color: '#E7DEC8' }}>
          What's their name?
        </h3>
        <p className="text-sm" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
          Enter the name of the person you're connecting with
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Input
            type="text"
            placeholder="Enter their name..."
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            className="w-full"
            style={{
              backgroundColor: '#3C2A21',
              borderColor: '#3D2A1F',
              color: '#E7DEC8',
            }}
            autoFocus
          />
        </div>

        <button
          type="submit"
          disabled={!name.trim()}
          className="w-full py-3 rounded-lg font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          style={{
            backgroundColor: name.trim() ? '#14B8A6' : '#3C2A21',
            color: name.trim() ? '#1A120B' : 'rgba(231, 222, 200, 0.4)',
          }}
        >
          Continue
        </button>
      </form>
    </motion.div>
  );
}

