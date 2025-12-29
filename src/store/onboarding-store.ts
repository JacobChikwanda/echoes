import { create } from 'zustand';

export type AttachmentStyle = 'SECURE' | 'ANXIOUS' | 'AVOIDANT';
export type CommunicationStyle = 'ASSERTIVE' | 'DIRECT' | 'RESERVED' | 'PASSIVE_AGGRESSIVE';

interface OnboardingChoice {
  scenarioId: string;
  selectedOption: number;
  attachmentWeight: AttachmentStyle;
  commWeight: CommunicationStyle;
}

interface OnboardingStore {
  name: string;
  choices: OnboardingChoice[];
  setName: (name: string) => void;
  addChoice: (choice: OnboardingChoice) => void;
  calculatePersonality: () => {
    attachment: AttachmentStyle;
    commStyle: CommunicationStyle;
  };
  reset: () => void;
}

export const useOnboardingStore = create<OnboardingStore>((set, get) => ({
  name: '',
  choices: [],
  setName: (name) => set({ name }),
  addChoice: (choice) => set((state) => ({ choices: [...state.choices, choice] })),
  calculatePersonality: () => {
    const { choices } = get();
    
    // Count occurrences of each attachment style
    const attachmentCounts: Record<AttachmentStyle, number> = {
      SECURE: 0,
      ANXIOUS: 0,
      AVOIDANT: 0,
    };
    
    // Count occurrences of each communication style
    const commCounts: Record<CommunicationStyle, number> = {
      ASSERTIVE: 0,
      DIRECT: 0,
      RESERVED: 0,
      PASSIVE_AGGRESSIVE: 0,
    };
    
    choices.forEach((choice) => {
      attachmentCounts[choice.attachmentWeight]++;
      commCounts[choice.commWeight]++;
    });
    
    // Find the most frequent attachment style
    const attachment = (Object.keys(attachmentCounts) as AttachmentStyle[]).reduce((a, b) =>
      attachmentCounts[a] > attachmentCounts[b] ? a : b
    );
    
    // Find the most frequent communication style
    const commStyle = (Object.keys(commCounts) as CommunicationStyle[]).reduce((a, b) =>
      commCounts[a] > commCounts[b] ? a : b
    );
    
    return { attachment, commStyle };
  },
  reset: () => set({ name: '', choices: [] }),
}));

