/**
 * Seller Parser — converts Jina proxy markdown into structured seller data.
 *
 * TWO real-world layouts are supported (both verified against captured fixtures):
 *
 *   A) Profile page  — https://www.fiverr.com/{username}
 *      Fields live in a bare-text "identity block" under the @handle line:
 *          @zishrat11
 *          **4.8**(229)
 *          Level 1
 *          Graphic Design Expert
 *          Bangladesh
 *          English, Bengali, Hindi
 *      Metadata uses sentence form: "Average response time: 1 hour".
 *      "Member since" / "Last delivery" are NOT rendered on this layout.
 *
 *   B) Gig sidebar   — the "## Get to know <Name>" block of a gig page
 *      Metadata uses bullet+compact form: "*   Member since**Nov 2017**".
 *
 * Rule (PROMPT.md §6): MISSING data is data. When the proxy output does not
 * contain a field we return null (or []). We never guess or fabricate.
 */

import { stripMarkdown, parseRating, extractSection } from './utils';
import { FetchError } from '../errors';

export interface SellerGigCard {
  slug: string;
  title: string | null;
  rating: number | null;
  reviewsCount: number | null;
  fromPrice: number | null;
}

export interface ParsedSellerProfile {
  username: string;
  displayName: string | null;
  title: string | null;
  level: string | null;
  rating: number | null;
  reviewsCount: number | null;
  country: string | null;
  memberSince: string | null;
  avgResponse: string | null;
  lastDelivery: string | null;
  languages: string[];
  bio: string | null;
  hourlyRate: string | null;
  clients: string[];
  gigCatalog: SellerGigCard[];
}

/** Fiverr seller level badges that can appear as a bare line. */
const LEVEL_LINE = /^(Level\s+[123]|Top Rated Seller|Fiverr Pro|Rising Talent|Vetted Pro)$/i;

/**
 * Anchoring the identity block must use only the unambiguous seller levels.
 * "Fiverr Pro" also appears as a site-nav item, so it is never a safe anchor.
 */
const LEVEL_ANCHOR = /^(Level\s+[123]|Top Rated Seller)$/i;

/** A profile rating token such as **4.8**(229). */
const RATING_TOKEN = /^\*\*\d+(?:\.\d+)?\*\*\(\d+\)$/;

// ── Main entry point ───────────────────────────────────────────────────────

export function readSellerProfile(markdown: string, username?: string): ParsedSellerProfile {
  const profile = parseSellerMarkdown(markdown, username);
  if (!profile.displayName && !profile.level && !profile.bio &&
      !profile.gigCatalog.length && profile.rating === null) {
    throw new FetchError('truncated', 'No seller details found. Include the full seller profile.');
  }
  return profile;
}

export function parseSellerMarkdown(markdown: string, username?: string): ParsedSellerProfile {
  const resolvedUsername = username?.trim() || parseSellerUsername(markdown);
  const identity = parseIdentityBlock(markdown, resolvedUsername);
  const docTitle = parseDocTitle(markdown);

  const country =
    matchOne(markdown, /From\*\*([^*]+)\*\*/) ?? // layout B
    identity.country; // layout A

  const titleFromDoc = docTitle?.title ?? null;
  const title =
    parseTitleFromGetToKnow(markdown) ?? // layout B
    titleFromDoc ??
    identity.title;

  return {
    username: resolvedUsername,
    displayName: parseDisplayName(markdown, docTitle?.name ?? null, identity),
    title,
    level: identity.level,
    rating: parseProfileRating(markdown),
    reviewsCount: parseProfileReviewsCount(markdown),
    country,
    memberSince: matchOne(markdown, /Member since\*\*([^*]+)\*\*/),
    avgResponse: parseAvgResponse(markdown),
    lastDelivery: matchOne(markdown, /Last delivery\*\*([^*]+)\*\*/),
    languages: parseLanguages(markdown, identity),
    bio: parseBio(markdown),
    hourlyRate: parseHourlyRate(markdown),
    clients: parseClients(markdown),
    gigCatalog: parseGigCatalog(markdown, resolvedUsername),
  };
}

// ── Username / doc title ───────────────────────────────────────────────────

function parseSellerUsername(md: string): string {
  const match = md.match(/URL Source:\s*https?:\/\/(?:www\.)?fiverr\.com\/([A-Za-z0-9_]+)/i);
  if (match) return match[1].toLowerCase();
  const any = md.match(/fiverr\.com\/([A-Za-z0-9_]+)\//i);
  return any ? any[1].toLowerCase() : '';
}

/**
 * Profile pages carry the name/title in the document <title>:
 *   "Title: Ishrat Zahan - Graphic Design Expert | Profile | Fiverr"
 * Returns null for gig pages (their title is "Username: I will ... for $N ...").
 */
function parseDocTitle(md: string): { name: string; title: string | null } | null {
  const line = md.match(/^Title:\s*(.+)$/m);
  if (!line) return null;
  const value = line[1].trim();

  // Reject gig-page titles.
  if (/^[^:]+:\s*I will\s/i.test(value)) return null;

  const withTitle = value.match(/^(.+?)\s+-\s+(.+?)\s*\|\s*Profile\s*\|\s*Fiverr$/i);
  if (withTitle) return { name: withTitle[1].trim(), title: withTitle[2].trim() };

  const nameOnly = value.match(/^(.+?)\s*\|\s*Profile\s*\|\s*Fiverr$/i);
  if (nameOnly) return { name: nameOnly[1].trim(), title: null };

  return null;
}

// ── Identity block (layout A) ──────────────────────────────────────────────

interface IdentityBlock {
  level: string | null;
  title: string | null;
  country: string | null;
  languages: string[];
  displayName: string | null;
}

/** Lines that mark the end of the identity block on a profile page. */
const BLOCK_TERMINATORS: RegExp[] = [
  /^about me$/i,
  /^skills$/i,
  /^more about me$/i,
  /^\*\*among my clients\*\*$/i,
  /^contact me$/i,
  /^see my services$/i,
  /^want to work on an hourly basis\?$/i,
  /^show all\b/i,
  /^!\[/,
  /^\[/,
  /^\*\s+/,
  /^#/,
  /^(offline|online|away)\b/i,
  /local time$/i,
  /^\d+-\d+\s+out of\b/i,
];

/**
 * Parses the stacked identity block of a profile page.
 *
 *   @zishrat11        <- anchor
 *   **4.8**(229)      <- rating token (dropped)
 *   Level 1           <- level (optional)
 *   Graphic Design Expert
 *   Bangladesh
 *   English, Bengali, Hindi   <- trailing comma list = languages
 */
function parseIdentityBlock(md: string, username: string): IdentityBlock {
  const empty: IdentityBlock = {
    level: null,
    title: null,
    country: null,
    languages: [],
    displayName: null,
  };

  const lines = md.split(/\r?\n/);
  let start = -1;
  let anchorLevel: string | null = null;

  // Anchor 1: the "@username" handle line.
  if (username) {
    const re = new RegExp(`^\\s*@${escapeRegExp(username)}\\s*$`, 'i');
    start = lines.findIndex((l) => re.test(l));
  }
  // Anchor 2: fall back to the level badge line and scan from there.
  if (start === -1) {
    const li = lines.findIndex((l) => LEVEL_ANCHOR.test(l.trim()));
    if (li === -1) return empty;
    anchorLevel = lines[li].trim();
    start = li - 1;
  }

  const collected: string[] = [];
  for (let i = start + 1; i < lines.length && collected.length < 8; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (BLOCK_TERMINATORS.some((t) => t.test(line))) break;
    collected.push(line);
  }

  // Drop the rating token.
  let entries = collected.filter((l) => !RATING_TOKEN.test(l));

  // Extract the level badge (if the anchor did not already supply it).
  let level = anchorLevel;
  if (!level) {
    const found = entries.find((l) => LEVEL_LINE.test(l));
    if (found) {
      level = found.trim();
      entries = entries.filter((l) => l !== found);
    }
  } else {
    entries = entries.filter((l) => !LEVEL_LINE.test(l));
  }

  // A trailing comma-separated list of plain words is the language list.
  let languages: string[] = [];
  const last = entries[entries.length - 1];
  if (last && last.includes(',')) {
    const parts = last.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0 && parts.every((p) => /^[A-Za-z][A-Za-z .'-]*$/.test(p))) {
      languages = parts;
      entries = entries.slice(0, -1);
    }
  }

  // What remains is [title?, country].
  let title: string | null = null;
  let country: string | null = null;
  if (entries.length >= 2) {
    title = entries[0];
    country = entries[1];
  } else if (entries.length === 1) {
    country = entries[0];
  }

  return { level, title, country, languages, displayName: null };
}

// ── Individual fields ──────────────────────────────────────────────────────

function parseDisplayName(
  md: string,
  docName: string | null,
  _identity: IdentityBlock
): string | null {
  // Layout B: "## Get to know <Name>"
  const getToKnow = md.match(/## Get to know\s+(.+)/);
  if (getToKnow) return stripMarkdown(getToKnow[1]);

  // Layout A: the document <title>.
  if (docName) return docName;

  // Layout A fallback: a capitalized name line sitting directly above the
  // first profile rating token, e.g. "Ishrat Zahan\n\n**4.8**(229)".
  const nearRating = md.match(
    /^\s*([A-Z][A-Za-z.'-]*(?:\s+[A-Z][A-Za-z.'-]*){0,3})\s*\n+\s*\*\*\d+(?:\.\d+)?\*\*\(\d+\)/m
  );
  if (nearRating) return nearRating[1].trim();

  return null;
}

/** Seller headline ("Graphic Design Expert") from the gig-page sidebar. */
function parseTitleFromGetToKnow(md: string): string | null {
  const idx = md.indexOf('## Get to know');
  if (idx === -1) return null;

  const section = extractSection(md, '## Get to know');
  const displayName = (md.match(/## Get to know\s+(.+)/) ?? [])[1]?.trim() ?? '';

  for (const raw of section.split('\n')) {
    const line = stripMarkdown(raw).trim();
    if (!line) continue;
    if (line.startsWith('![') || line.startsWith('[') || line.startsWith('#')) continue;
    if (RATING_TOKEN.test(line)) continue;
    if (LEVEL_LINE.test(line)) continue;
    if (/^contact me$/i.test(line)) continue;
    if (displayName && line === stripMarkdown(displayName)) continue; // the repeated name
    if (line.length > 0 && line.length < 100) return line;
  }
  return null;
}

function parseProfileRating(md: string): number | null {
  const scope = scopedToSellerBlock(md);
  const parsed = parseRating(scope);
  return parsed ? parsed.rating : null;
}

function parseProfileReviewsCount(md: string): number | null {
  const scope = scopedToSellerBlock(md);
  const parsed = parseRating(scope);
  return parsed ? parsed.reviewsCount : null;
}

/**
 * Gig pages contain many **4.8**(142) tokens (gig cards, reviews). Restrict the
 * search to the "Get to know" block when it exists, so we read the seller's
 * profile rating and not a gig card's rating.
 */
function scopedToSellerBlock(md: string): string {
  const idx = md.indexOf('## Get to know');
  if (idx === -1) return md; // profile page — first token is the profile rating
  return md.substring(idx);
}

function parseAvgResponse(md: string): string | null {
  // Layout B: "*   Avg. response time**1 hour**"
  const compact = md.match(/Avg\.\s*response\s*time\*\*([^*]+)\*\*/i);
  if (compact) return compact[1].trim();

  // Layout A: "Average response time: 1 hour"
  const sentence = md.match(/Average response time:\s*([^\n]+)/i);
  if (sentence) return sentence[1].trim();

  return null;
}

function parseLanguages(md: string, identity: IdentityBlock): string[] {
  // Layout B: "*   Languages\n\n**Bengali, English, Hindi**"
  const compact = md.match(/Languages\s*\n+\s*\*\*([^*]+)\*\*/i);
  if (compact) {
    return compact[1]
      .split(',')
      .map((l) => l.trim())
      .filter(Boolean);
  }

  // Layout A: bare comma list inside the identity block.
  if (identity.languages.length) return identity.languages;

  return [];
}

function parseHourlyRate(md: string): string | null {
  const match = md.match(/\*\*\$([\d.,]+)\*\*\s*\/\s*hour/i);
  return match ? `$${match[1]}` : null;
}

// ── Bio ────────────────────────────────────────────────────────────────────

function parseBio(md: string): string | null {
  // Layout B (gig page): the paragraph after the bold language list.
  if (md.includes('## Get to know')) {
    const section = extractSection(md, '## Get to know');
    const afterLanguages = section.match(
      /\*\*[^*]+\*\*\s*\n\s*\n((?:(?!\*\*Among|\+ See|Contact me).)+)/s
    );
    const bio = afterLanguages ? cleanBio(afterLanguages[1]) : null;
    if (bio) return bio;
  }

  // Layout A (profile page): the "About me" block, up to the Skills section.
  const about = md.match(
    /^(?:About me|About Me)\s*$\n+([\s\S]*?)(?=^Skills\s*$|^\*\*Among my clients\*\*|^\+2\s*$|^More about me\s*$|^\*\*Among)/m
  );
  if (about) {
    const bio = cleanBio(about[1]);
    if (bio) return bio;
  }

  return null;
}

function cleanBio(raw: string): string | null {
  const text = raw
    .replace(/!\[Image \d+:.*?\]\(.*?\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/Read more\.\.\.\s*Read more/gi, '')
    .replace(/\+ See More/gi, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Short leftovers are UI chrome, not biography text.
  if (text.length < 20) return null;
  return text;
}

// ── Clients ────────────────────────────────────────────────────────────────

function parseClients(md: string): string[] {
  const start = md.search(/\*\*Among my clients\*\*/i);
  if (start === -1) return [];

  const after = md.substring(start);
  const clients: string[] = [];
  const pattern = /!\[Image \d+:\s*([^\]]+)\]/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(after)) !== null) {
    const name = match[1].trim();
    if (!name || name.startsWith('Image')) continue;
    if (name.length > 60) continue;
    if (!clients.includes(name)) clients.push(name);
    // Stop as soon as we leave the client bullet list.
    const tail = after.substring(match.index + match[0].length, match.index + match[0].length + 400);
    if (!/^\s*(\n\s*\n)?\s*\*\s+!\[Image/.test(tail)) break;
  }

  return clients;
}

// ── Gig catalog ────────────────────────────────────────────────────────────

/**
 * Profile page gig cards ("See my services"):
 *
 *   ![Image 12](...)
 *   Graphics & Design
 *   I will design barcode label, sticker, hangtag, price tag etc
 *   **4.8**(142)
 *   From$9 / project
 *   [More details](https://www.fiverr.com/zishrat11/<slug>?ref_ctx_id=...)
 */
function parseGigCatalog(md: string, username: string): SellerGigCard[] {
  const cards: SellerGigCard[] = [];
  const userPattern = username ? escapeRegExp(username) : '[A-Za-z0-9_]+';

  // Pattern 1 — title / rating / price lines preceding a "More details" link.
  const stacked = new RegExp(
    '^(I will[^\\n]*)\\n+' +
      '\\s*\\*\\*(\\d+(?:\\.\\d+)?)\\*\\*\\((\\d+)\\)\\n+' +
      '\\s*From\\$([\\d,]+)[^\\n]*\\n+' +
      '\\s*\\[More details\\]\\(https:\\/\\/(?:www\\.)?fiverr\\.com\\/(' +
      userPattern +
      ')\\/([a-z0-9-]+)',
    'gmi'
  );
  collectCards(md, stacked, 2, cards, username);

  // Pattern 2 — linked title followed by rating + price (alternate rendering).
  const linked = new RegExp(
    '\\[I will ([^\\]]+)\\]\\(https:\\/\\/(?:www\\.)?fiverr\\.com\\/(' +
      userPattern +
      ')\\/([a-z0-9-]+)[^)]*\\)' +
      '[\\s\\S]{0,400}?\\*\\*(\\d+(?:\\.\\d+)?)\\*\\*\\((\\d+)\\)' +
      '[\\s\\S]{0,200}?From\\$([\\d,]+)',
    'gmi'
  );
  collectCards(md, linked, 3, cards, username);

  // Fallback — no rating/price rendered: list the slugs we can see, with nulls.
  if (cards.length === 0 && username) {
    const slugPattern = new RegExp(
      'https:\\/\\/(?:www\\.)?fiverr\\.com\\/' + escapeRegExp(username) + '\\/([a-z0-9-]+)',
      'gi'
    );
    const seen = new Set<string>();
    let match: RegExpExecArray | null;
    while ((match = slugPattern.exec(md)) !== null) {
      const slug = match[1];
      if (seen.has(slug)) continue;
      seen.add(slug);
      cards.push({ slug, title: null, rating: null, reviewsCount: null, fromPrice: null });
    }
  }

  return cards;
}

/**
 * @param slugGroup index (1-based) of the slug capture group inside the regex.
 */
function collectCards(
  md: string,
  pattern: RegExp,
  titleGroup: number,
  cards: SellerGigCard[],
  username: string
): void {
  // Capture-group layout differs per pattern:
  //   stacked: 1=title 2=rating 3=count 4=price 5=username 6=slug
  //   linked:  1=title 2=username 3=slug 4=rating 5=count 6=price
  const stacked = titleGroup === 2;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(md)) !== null) {
    const slug = stacked ? match[6] : match[3];
    if (!slug) continue;
    if (username && (stacked ? match[5] : match[2])?.toLowerCase() !== username.toLowerCase()) {
      continue;
    }
    if (cards.some((c) => c.slug === slug)) continue;

    const ratingRaw = stacked ? match[2] : match[4];
    const countRaw = stacked ? match[3] : match[5];
    const priceRaw = stacked ? match[4] : match[6];

    cards.push({
      slug,
      title: stripMarkdown(match[1]),
      rating: ratingRaw ? parseFloat(ratingRaw) : null,
      reviewsCount: countRaw ? parseInt(countRaw, 10) : null,
      fromPrice: priceRaw ? parseFloat(priceRaw.replace(/,/g, '')) : null,
    });
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────

function matchOne(md: string, pattern: RegExp): string | null {
  const match = md.match(pattern);
  return match ? match[1].trim() : null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
