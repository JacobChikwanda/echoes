'use client';

import { motion } from 'framer-motion';
import { Heart, Users, MessageCircle, Eye, Briefcase } from 'lucide-react';

export type ConnectionGoal = 
  | 'winning-them-over'
  | 'better-friend'
  | 'fixing-misunderstanding'
  | 'checking-vibes'
  | 'professional';

interface Goal {
  id: ConnectionGoal;
  label: string;
  description: string;
  icon: React.ReactNode;
}

const goals: Goal[] = [
  {
    id: 'winning-them-over',
    label: 'Winning them over',
    description: 'Romantic interest or attraction',
    icon: <Heart className="h-5 w-5" />,
  },
  {
    id: 'better-friend',
    label: 'Being a better friend',
    description: 'Platonic connection',
    icon: <Users className="h-5 w-5" />,
  },
  {
    id: 'fixing-misunderstanding',
    label: 'Fixing a misunderstanding',
    description: 'Conflict resolution',
    icon: <MessageCircle className="h-5 w-5" />,
  },
  {
    id: 'checking-vibes',
    label: 'Just checking the vibes',
    description: 'Curiosity and awareness',
    icon: <Eye className="h-5 w-5" />,
  },
  {
    id: 'professional',
    label: 'Professional/Formal',
    description: 'Work or respect',
    icon: <Briefcase className="h-5 w-5" />,
  },
];

interface GoalSelectionProps {
  selectedGoal: ConnectionGoal | null;
  onSelectGoal: (goal: ConnectionGoal) => void;
  onContinue?: () => void;
  connectionName?: string;
}

export function GoalSelection({ selectedGoal, onSelectGoal, onContinue, connectionName }: GoalSelectionProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 h-full flex flex-col"
    >
      <div className="text-center space-y-2 flex-shrink-0 px-1">
        <h3 className="text-lg font-semibold" style={{ color: '#E7DEC8' }}>
          Tell me about this vibe
        </h3>
        {connectionName && (
          <p className="text-sm px-2" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
            Let's see what the echoes say about your chat with {connectionName}
          </p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden min-w-0">
        <div className="grid grid-cols-1 gap-3 pb-4 pr-1">
        {goals.map((goal) => {
          const isSelected = selectedGoal === goal.id;
          
          return (
            <motion.button
              key={goal.id}
              onClick={() => onSelectGoal(goal.id)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className={`p-5 rounded-lg border-2 transition-all text-left w-full min-w-0 ${
                isSelected
                  ? 'border-[#14B8A6] bg-[#14B8A6]/10'
                  : 'border-[#3C2A21] bg-[#3C2A21] hover:border-[#14B8A6]/50'
              }`}
            >
              <div className="flex items-start gap-4 min-w-0">
                <div
                  className={`p-2.5 rounded-lg flex-shrink-0 ${
                    isSelected ? 'bg-[#14B8A6] text-[#1A120B]' : 'bg-[#1A120B] text-[#E7DEC8]'
                  }`}
                >
                  {goal.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <p
                    className={`font-medium mb-1.5 break-words ${
                      isSelected ? 'text-[#E7DEC8]' : 'text-[#E7DEC8]/80'
                    }`}
                  >
                    {goal.label}
                  </p>
                  <p className="text-xs break-words" style={{ color: 'rgba(231, 222, 200, 0.6)' }}>
                    {goal.description}
                  </p>
                </div>
                {isSelected && (
                  <div className="w-6 h-6 rounded-full bg-[#14B8A6] flex items-center justify-center flex-shrink-0">
                    <span className="text-[#1A120B] text-xs">✓</span>
                  </div>
                )}
              </div>
            </motion.button>
          );
        })}
        </div>
      </div>

      {onContinue && (
        <div className="flex-shrink-0 pt-5 border-t" style={{ borderColor: '#3C2A21' }}>
          <motion.button
            onClick={onContinue}
            disabled={!selectedGoal}
            whileHover={{ scale: selectedGoal ? 1.02 : 1 }}
            whileTap={{ scale: selectedGoal ? 0.98 : 1 }}
            className={`w-full py-3.5 px-6 rounded-lg font-medium transition-all ${
              selectedGoal
                ? 'bg-[#14B8A6] text-[#1A120B] hover:bg-[#14B8A6]/90 cursor-pointer'
                : 'bg-[#3C2A21] text-[#E7DEC8]/40 cursor-not-allowed'
            }`}
          >
            Continue
          </motion.button>
        </div>
      )}
    </motion.div>
  );
}

