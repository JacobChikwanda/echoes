export type AttachmentStyle = 'SECURE' | 'ANXIOUS' | 'AVOIDANT';
export type CommunicationStyle = 'ASSERTIVE' | 'DIRECT' | 'RESERVED' | 'PASSIVE_AGGRESSIVE';

export type IconName = 'Ear' | 'Clock' | 'MessageSquare' | 'Heart' | 'Handshake' | 'Zap';

export interface ScenarioOption {
  text: string;
  iconName: IconName;
  attachmentWeight: AttachmentStyle;
  commWeight: CommunicationStyle;
}

export interface Scenario {
  id: string;
  text: string;
  options: [ScenarioOption, ScenarioOption];
}

export const scenarios: Scenario[] = [
  {
    id: 'pressure-test',
    text: "You're exhausted after work. A close friend calls crying. What's your natural move?",
    options: [
      {
        text: "I'm tired, but I'll listen for 10 minutes.",
        iconName: 'Ear',
        attachmentWeight: 'SECURE',
        commWeight: 'ASSERTIVE',
      },
      {
        text: "I'll text them later when I have energy.",
        iconName: 'Clock',
        attachmentWeight: 'AVOIDANT',
        commWeight: 'RESERVED',
      },
    ],
  },
  {
    id: 'silence-test',
    text: "You send a long, heartfelt text. They reply with 'Cool.' How do you react?",
    options: [
      {
        text: 'Ask if they are okay or if you said something wrong.',
        iconName: 'MessageSquare',
        attachmentWeight: 'ANXIOUS',
        commWeight: 'DIRECT',
      },
      {
        text: 'Assume they are busy and put your phone away.',
        iconName: 'Heart',
        attachmentWeight: 'SECURE',
        commWeight: 'RESERVED',
      },
    ],
  },
  {
    id: 'conflict-test',
    text: 'A coworker takes credit for your idea in a meeting.',
    options: [
      {
        text: 'Pull them aside after to clear the air.',
        iconName: 'Handshake',
        attachmentWeight: 'SECURE',
        commWeight: 'ASSERTIVE',
      },
      {
        text: 'Say nothing but stop helping them in the future.',
        iconName: 'Zap',
        attachmentWeight: 'AVOIDANT',
        commWeight: 'PASSIVE_AGGRESSIVE',
      },
    ],
  },
];

