/**
 * Generate a unique ID using timestamp and random components
 * Formula: timestamp + random + counter (if needed)
 */
let counter = 0;

export function generateUniqueId(prefix: string = 'id'): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 11);
  const count = counter++;
  
  // Combine: prefix-timestamp-random-counter
  // This ensures uniqueness even if called multiple times in the same millisecond
  return `${prefix}-${timestamp}-${random}-${count}`;
}

/**
 * Generate a unique message ID
 */
export function generateMessageId(personaId: string, index: number): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 9);
  
  // Formula: personaId-index-timestamp-random
  return `msg-${personaId}-${index}-${timestamp}-${random}`;
}

