export interface ExtractedMessage {
  sender: 'user' | 'other';
  text: string;
  order: number;
  isSticker?: boolean;
  isImage?: boolean;
}

