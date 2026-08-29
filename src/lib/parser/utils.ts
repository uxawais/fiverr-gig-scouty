/**
 * Parser utility functions for extracting structured data from Jina proxy markdown.
 * Pure functions — no side effects, no network calls.
 */

/** Strip markdown formatting: bold, links, image tokens */
export function stripMarkdown(text: string): string {
  if (!text) return '';
  return text
    // Normalise the typographic punctuation the reader proxy emits (’ “ ” …)
    // to plain ASCII, so display text and search behave predictably.
    .replace(/[\u2018\u2019\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201F]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, '-')
    // Remove image tokens like "Image N: ..."
    .replace(/!\[Image \d+:.*?\]\(.*?\)/g, '')
    // Remove markdown links, keep text: [text](url) → text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    // Remove bold/italic markers
    .replace(/\*\*\*/g, '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    // Remove leftover image refs
    .replace(/Image \d+:\s*/g, '')
    // Clean up extra whitespace
    .replace(/\s+/g, ' ')
    .trim();
}

/** Parse a price string like "$5" or "$14.05" → number */
export function parsePrice(text: string): number | null {
  if (!text) return null;
  const match = text.match(/\$\s*([\d,]+(?:\.\d+)?)/);
  if (!match) return null;
  return parseFloat(match[1].replace(/,/g, ''));
}

/** Parse rating string like "**4.2**(12 reviews)" or "**4.2**(12)" */
export function parseRating(text: string): { rating: number; reviewsCount: number } | null {
  // Match patterns like **4.2**(12 reviews) or **4.2**(12)
  const match = text.match(/\*\*(\d+(?:\.\d+)?)\*\*\s*\((\d+)(?:\s*reviews?)?\)/);
  if (!match) return null;
  return {
    rating: parseFloat(match[1]),
    reviewsCount: parseInt(match[2], 10),
  };
}

/** Parse star breakdown like "5 Stars(11)" → { "5": 11 } */
export function parseStarBreakdown(text: string): Record<string, number> {
  const breakdown: Record<string, number> = {};
  const pattern = /(\d)\s*Star[s]?\s*\((\d+)\)/g;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    breakdown[match[1]] = parseInt(match[2], 10);
  }
  return breakdown;
}

/** Parse sub-scores like "Seller communication level **4.5**" */
export function parseSubScores(text: string): { communication?: number; quality?: number; value?: number } | null {
  const scores: { communication?: number; quality?: number; value?: number } = {};
  
  const commMatch = text.match(/Seller communication level\s*\*\*(\d+(?:\.\d+)?)\*\*/);
  if (commMatch) scores.communication = parseFloat(commMatch[1]);
  
  const qualMatch = text.match(/Quality of delivery\s*\*\*(\d+(?:\.\d+)?)\*\*/);
  if (qualMatch) scores.quality = parseFloat(qualMatch[1]);
  
  const valMatch = text.match(/Value of delivery\s*\*\*(\d+(?:\.\d+)?)\*\*/);
  if (valMatch) scores.value = parseFloat(valMatch[1]);
  
  if (Object.keys(scores).length === 0) return null;
  return scores;
}

/** Extract a section between two headings */
export function extractSection(markdown: string, startHeading: string, endPattern?: RegExp): string {
  const startIdx = markdown.indexOf(startHeading);
  if (startIdx === -1) return '';
  
  const afterStart = markdown.substring(startIdx + startHeading.length);
  
  if (endPattern) {
    const endMatch = afterStart.match(endPattern);
    if (endMatch && endMatch.index !== undefined) {
      return afterStart.substring(0, endMatch.index).trim();
    }
  }
  
  // Default: go until next ## heading
  const nextHeading = afterStart.match(/\n## /);
  if (nextHeading && nextHeading.index !== undefined) {
    return afterStart.substring(0, nextHeading.index).trim();
  }
  
  return afterStart.trim();
}

/** Parse country from flag emoji image pattern */
export function parseCountryFromReview(text: string): string | null {
  // Pattern: ![Image N: CC](flag-url)\nCountryName
  const match = text.match(/!\[Image \d+:\s*([A-Z]{2})\]/);
  if (match) return match[1];
  return null;
}

/** Parse delivery time text, handling express pricing */
export function parseDeliveryTime(text: string): string {
  if (!text) return '';
  // "1 day" or "2 days" or "1 day (+$20)"
  return text.replace(/\s*\(\+\$\d+\)/, '').trim();
}

/** Hash a string for description change detection */
export function hashString(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0; // Convert to 32-bit int
  }
  return hash.toString(16);
}
