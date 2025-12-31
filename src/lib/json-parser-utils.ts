/**
 * Robust JSON parsing utilities with fallback and validation
 */

/**
 * Complete incomplete JSON by adding missing closing braces/brackets and closing unterminated strings
 */
export function completeIncompleteJSON(jsonText: string): string {
  let completed = jsonText.trim();
  
  // First, check for and close any unterminated strings
  let inString = false;
  let escapeNext = false;
  let lastStringStart = -1;
  
  for (let i = 0; i < completed.length; i++) {
    const char = completed[i];
    
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    
    if (char === '\\') {
      escapeNext = true;
      continue;
    }
    
    if (char === '"') {
      if (inString) {
        // Closing a string
        inString = false;
        lastStringStart = -1;
      } else {
        // Opening a string
        inString = true;
        lastStringStart = i;
      }
    }
  }
  
  // If we're still in a string at the end, close it
  if (inString && lastStringStart >= 0) {
    // Find where to close the string - before any structural characters
    const remaining = completed.substring(lastStringStart + 1);
    const nextStructural = remaining.search(/[\s]*[:,\}\]\]]/);
    
    if (nextStructural > 0) {
      // Close before the structural character
      const stringEnd = lastStringStart + 1 + nextStructural;
      completed = completed.substring(0, stringEnd).trim() + '"' + completed.substring(stringEnd);
    } else {
      // Just close at the end
      completed = completed.trim() + '"';
    }
  }
  
  // Count brackets to see if JSON is complete
  const openBraces = (completed.match(/\{/g) || []).length;
  const closeBraces = (completed.match(/\}/g) || []).length;
  const openBrackets = (completed.match(/\[/g) || []).length;
  const closeBrackets = (completed.match(/\]/g) || []).length;
  
  // If we have an incomplete array, try to close it
  if (openBrackets > closeBrackets) {
    // Find the last incomplete element
    const lastComma = completed.lastIndexOf(',');
    if (lastComma > -1) {
      // Remove trailing comma if present
      const beforeComma = completed.substring(0, lastComma);
      const afterComma = completed.substring(lastComma + 1);
      // Check if after comma is just whitespace
      if (afterComma.trim().length === 0) {
        completed = beforeComma;
      }
    }
    // Add missing closing brackets
    completed = completed + ']'.repeat(openBrackets - closeBrackets);
  }
  
  // If we have an incomplete object, try to close it
  if (openBraces > closeBraces) {
    // Remove trailing comma if present
    const lastComma = completed.lastIndexOf(',');
    if (lastComma > -1 && completed.substring(lastComma + 1).trim().length === 0) {
      completed = completed.substring(0, lastComma);
    }
    // Add missing closing braces
    completed = completed + '}'.repeat(openBraces - closeBraces);
  }
  
  return completed;
}

/**
 * Extract JSON from text that might contain markdown or other formatting
 */
export function extractJSONFromText(text: string): string | null {
  const trimmed = text.trim();
  
  // Method 1: Extract from markdown code blocks (both arrays and objects)
  const markdownMatch = trimmed.match(/```(?:json)?\s*(\[[\s\S]*?\]|\{[\s\S]*?\})\s*```/);
  if (markdownMatch && markdownMatch[1]) {
    return markdownMatch[1].trim();
  }
  
  // Method 2: Find first JSON array
  const arrayMatch = trimmed.match(/(\[[\s\S]*?\])/);
  if (arrayMatch && arrayMatch[1]) {
    return arrayMatch[1].trim();
  }
  
  // Method 3: Find JSON object
  const objectMatch = trimmed.match(/(\{[\s\S]*?\})/);
  if (objectMatch && objectMatch[1]) {
    return objectMatch[1].trim();
  }
  
  // Method 4: If text starts with [ or {, assume it's JSON
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    return trimmed;
  }
  
  return null;
}

/**
 * Fix common JSON issues like unescaped quotes in strings and unterminated strings
 */
export function fixJSONString(jsonText: string): string {
  let inString = false;
  let escapeNext = false;
  let result = '';
  let stringStart = -1;
  
  for (let i = 0; i < jsonText.length; i++) {
    const char = jsonText[i];
    
    if (escapeNext) {
      result += char;
      escapeNext = false;
      continue;
    }
    
    if (char === '\\') {
      escapeNext = true;
      result += char;
      continue;
    }
    
    if (char === '"' && !escapeNext) {
      // Check if this is a string delimiter or an unescaped quote inside a string
      if (inString) {
        // We're inside a string - check if this quote is followed by valid JSON structural characters
        // Look ahead to see if this looks like the end of a string
        const nextChars = jsonText.substring(i + 1, i + 20).trim();
        
        // Check if immediately followed (after optional whitespace) by structural characters
        // These indicate the string has ended: : , } ]
        const isEndOfString = /^\s*([:,\}\]])/.test(nextChars) || 
                              nextChars === '' || 
                              i === jsonText.length - 1 ||
                              /^\s*$/.test(nextChars); // Only whitespace until end
        
        if (isEndOfString) {
          // This is the end of the string
          inString = false;
          stringStart = -1;
          result += char;
        } else {
          // This is an unescaped quote inside a string - MUST escape it
          // Any quote inside a string that's not followed by structural chars must be escaped
          result += '\\"';
        }
      } else {
        // Starting a new string
        inString = true;
        stringStart = i;
        result += char;
      }
    } else {
      result += char;
      
      // If we're in a string and encounter structural characters, we might need to close it
      if (inString) {
        // Check if we've reached the end of the JSON or encountered a structural character
        // that suggests the string should have been closed
        const nextChars = jsonText.substring(i + 1, i + 5);
        
        // If we see a colon, comma, closing brace, or closing bracket after whitespace,
        // the string should have been closed
        if (nextChars.match(/^\s*[:,\}\]\]]/)) {
          // Close the string and add the quote
          result += '"';
          inString = false;
          stringStart = -1;
        }
        // If we're at the end of the text and still in a string, close it
        else if (i === jsonText.length - 1) {
          result += '"';
          inString = false;
          stringStart = -1;
        }
      }
    }
  }
  
  // If we're still in a string at the end, close it
  if (inString) {
    result += '"';
  }
  
  return result;
}

/**
 * Aggressively fix quotes by scanning around error position and escaping unescaped quotes
 */
function aggressivelyFixQuotes(jsonText: string, errorPos: number): string {
  // Scan backwards from error position to find the problematic quote
  let inString = false;
  let escapeNext = false;
  let result = '';
  let lastQuoteBeforeError = -1;
  
  // Find the last quote before the error
  for (let i = errorPos - 1; i >= 0; i--) {
    const char = jsonText[i];
    
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    
    if (char === '\\') {
      escapeNext = true;
      continue;
    }
    
    if (char === '"') {
      // Check if this is inside a string by looking at context
      const beforeQuote = jsonText.substring(Math.max(0, i - 10), i);
      const afterQuote = jsonText.substring(i + 1, Math.min(jsonText.length, i + 10));
      
      // If quote is followed by text (not structural char), it's likely unescaped inside string
      if (/[a-zA-Z0-9\s]/.test(afterQuote[0] || '')) {
        lastQuoteBeforeError = i;
        break;
      }
    }
  }
  
  if (lastQuoteBeforeError >= 0) {
    // Escape the problematic quote
    result = jsonText.substring(0, lastQuoteBeforeError) + '\\"' + jsonText.substring(lastQuoteBeforeError + 1);
    return result;
  }
  
  return jsonText;
}

/**
 * Aggressively fix unterminated strings by closing them at error position
 */
function fixUnterminatedStrings(jsonText: string, errorPos: number): string {
  let result = jsonText.substring(0, errorPos);
  let inString = false;
  let escapeNext = false;
  let lastQuotePos = -1;
  
  // Scan backwards from error position to find if we're in a string
  for (let i = errorPos - 1; i >= 0; i--) {
    const char = result[i];
    
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    
    if (char === '\\') {
      escapeNext = true;
      continue;
    }
    
    if (char === '"') {
      // Found a quote - check if it's opening or closing
      const nextChars = result.substring(i + 1, Math.min(i + 5, errorPos)).trim();
      if (nextChars.startsWith(':') || nextChars.startsWith(',')) {
        // This was likely a closing quote, we're not in a string
        break;
      } else {
        // This might be an opening quote
        lastQuotePos = i;
        inString = true;
        break;
      }
    }
  }
  
  // If we're in a string, close it and continue
  if (inString && lastQuotePos >= 0) {
    // Find where the string should end (before next structural character)
    const remaining = jsonText.substring(errorPos);
    const nextStructural = remaining.search(/[\s]*[:,\}\]\]]/);
    
    if (nextStructural > 0) {
      // Close the string before the structural character
      result = jsonText.substring(0, errorPos + nextStructural);
      result = result.trim();
      if (!result.endsWith('"')) {
        result += '"';
      }
      result += jsonText.substring(errorPos + nextStructural);
    } else {
      // Just close the string at error position
      result = jsonText.substring(0, errorPos);
      if (!result.endsWith('"')) {
        result += '"';
      }
      result += jsonText.substring(errorPos);
    }
  } else {
    // Not in a string, just return original with attempt to close
    result = jsonText;
  }
  
  return result;
}

/**
 * Extract partial valid JSON by truncating at error position and closing structures
 */
function extractPartialValidJSON(jsonText: string, errorPos: number): string | null {
  try {
    // Try to extract valid JSON up to the error position
    let partial = jsonText.substring(0, errorPos);
    
    // Find the last complete object/array before the error
    // Look for the last closing brace or bracket
    const lastBrace = partial.lastIndexOf('}');
    const lastBracket = partial.lastIndexOf(']');
    const lastComplete = Math.max(lastBrace, lastBracket);
    
    if (lastComplete > 0) {
      // Extract up to the last complete structure
      partial = jsonText.substring(0, lastComplete + 1);
      
      // Try to close any incomplete arrays/objects
      const completed = completeIncompleteJSON(partial);
      const fixed = fixJSONString(completed);
      
      // Validate it's parseable
      JSON.parse(fixed);
      return fixed;
    }
    
    return null;
  } catch {
    return null;
  }
}

/**
 * Extract JSON object by counting braces (handles nested objects properly)
 */
export function extractJSONByBraces(text: string): string | null {
  // First, try to find JSON in markdown code blocks
  const markdownStart = text.indexOf('```json');
  const markdownStartAlt = text.indexOf('```');
  
  let startIdx = -1;
  
  if (markdownStart !== -1) {
    // Find the opening brace after ```json
    startIdx = text.indexOf('{', markdownStart + 7);
  } else if (markdownStartAlt !== -1) {
    // Find the opening brace after ```
    startIdx = text.indexOf('{', markdownStartAlt + 3);
  } else {
    // No markdown, find first opening brace
    startIdx = text.indexOf('{');
  }
  
  if (startIdx === -1) {
    return null;
  }
  
  // Count braces to find the matching closing brace
  let braceCount = 0;
  let inString = false;
  let escapeNext = false;
  let endIdx = startIdx;
  
  for (let i = startIdx; i < text.length; i++) {
    const char = text[i];
    
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    
    if (char === '\\') {
      escapeNext = true;
      continue;
    }
    
    if (char === '"' && !escapeNext) {
      inString = !inString;
      continue;
    }
    
    if (!inString) {
      if (char === '{') {
        braceCount++;
      } else if (char === '}') {
        braceCount--;
        if (braceCount === 0) {
          endIdx = i + 1;
          break;
        }
      }
    }
  }
  
  if (braceCount === 0 && endIdx > startIdx) {
    return text.substring(startIdx, endIdx);
  }
  
  return null;
}

/**
 * Enhanced safe parse for Gemini responses with better quote handling
 */
export function safeParseGeminiJSON<T>(text: string, fallback: T | null = null): T | null {
  try {
    // First, try extracting JSON using the existing method
    let jsonText = extractJSONFromText(text);
    
    // If extraction failed, try the brace-counting method
    if (!jsonText) {
      jsonText = extractJSONByBraces(text);
    }
    
    if (!jsonText) {
      return fallback;
    }
    
    // Try parsing as-is first
    try {
      return JSON.parse(jsonText) as T;
    } catch (e) {
      // If that fails, try fixing common issues
      const fixed = fixJSONString(jsonText);
      try {
        return JSON.parse(fixed) as T;
      } catch (e2) {
        // Check if error indicates unterminated string or property name issue
        const errorMsg = (e2 as any).message || '';
        const isPropertyNameError = errorMsg.includes("Expected double-quoted property name") || 
                                   errorMsg.includes("Expected ',' or '}' after property value");
        
        if (isPropertyNameError) {
          // This usually means an unescaped quote broke the JSON structure
          // Try to fix it more aggressively by re-applying quote fixing
          const errorPos = errorMsg.match(/position (\d+)/)?.[1];
          if (errorPos) {
            const pos = parseInt(errorPos);
            try {
              // First, try to fix unterminated strings at the error position
              const stringFixed = fixUnterminatedStrings(fixed, pos);
              // Re-apply quote fixing more aggressively
              const reFixed = fixJSONString(stringFixed);
              // Try parsing
              return JSON.parse(reFixed) as T;
            } catch (e2a) {
              // If that fails, try a more aggressive fix: scan backwards and forward
              try {
                // Find the problematic quote and escape it
                const aggressiveFixed = aggressivelyFixQuotes(fixed, pos);
                return JSON.parse(aggressiveFixed) as T;
              } catch (e2b) {
                // Continue to completeIncompleteJSON
              }
            }
          }
        }
        
        // Try completing incomplete JSON
        const completed = completeIncompleteJSON(fixed);
        try {
          return JSON.parse(completed) as T;
        } catch (e3) {
          console.error('Failed to parse JSON after all attempts:', e3);
          const errorPos = (e3 as any).message?.match(/position (\d+)/)?.[1];
          if (errorPos) {
            const pos = parseInt(errorPos);
            console.error('Error at position:', pos);
            console.error('Context around error:', jsonText.substring(Math.max(0, pos - 100), Math.min(jsonText.length, pos + 100)));
            
            // Try one more time with aggressive string termination
            try {
              const aggressiveFixed = fixUnterminatedStrings(jsonText, pos);
              const reFixed = fixJSONString(aggressiveFixed); // Re-apply quote fixing
              return JSON.parse(reFixed) as T;
            } catch (e4) {
              console.error('Aggressive fix also failed:', e4);
              // Last resort: try to extract just the valid parts and reconstruct
              try {
                const partialJSON = extractPartialValidJSON(jsonText, pos);
                if (partialJSON) {
                  return JSON.parse(partialJSON) as T;
                }
              } catch (e5) {
                console.error('Partial extraction also failed:', e5);
              }
            }
          }
          return fallback;
        }
      }
    }
  } catch (error) {
    console.error('Error in safeParseGeminiJSON:', error);
    return fallback;
  }
}

/**
 * Safely parse JSON with multiple fallback strategies
 */
export function safeParseJSON<T>(text: string, fallback: T | null = null): T | null {
  try {
    // First, try direct parsing
    return JSON.parse(text) as T;
  } catch (error) {
    // Try extracting JSON from text
    const extracted = extractJSONFromText(text);
    if (extracted) {
      try {
        return JSON.parse(extracted) as T;
      } catch (e) {
        // Try completing incomplete JSON
        const completed = completeIncompleteJSON(extracted);
        try {
          return JSON.parse(completed) as T;
        } catch (e2) {
          console.error('Failed to parse JSON after all attempts:', e2);
          return fallback;
        }
      }
    }
    
    console.error('Failed to extract JSON from text:', error);
    return fallback;
  }
}

/**
 * Validate that a parsed message has required fields
 */
export function validateMessage(msg: any): boolean {
  return (
    msg &&
    typeof msg === 'object' &&
    typeof msg.sender === 'string' &&
    typeof msg.text === 'string' &&
    msg.sender.length > 0 &&
    msg.text.length > 0 &&
    (msg.sender === 'user' || msg.sender === 'other')
  );
}

/**
 * Validate and normalize an array of messages
 */
export function validateAndNormalizeMessages(messages: any[]): Array<{
  sender: string;
  text: string;
  order: number;
  isSticker?: boolean;
  isImage?: boolean;
}> {
  if (!Array.isArray(messages)) {
    return [];
  }
  
  return messages
    .filter(validateMessage)
    .map((msg, index) => ({
      sender: msg.sender === 'user' ? 'user' : 'other',
      text: String(msg.text || '').trim(),
      order: typeof msg.order === 'number' ? msg.order : index + 1,
      isSticker: Boolean(msg.isSticker),
      isImage: Boolean(msg.isImage),
    }))
    .filter(msg => msg.text.length > 0); // Remove empty messages
}

