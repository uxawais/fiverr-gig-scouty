/**
 * Gig Parser — converts Jina proxy markdown of a Fiverr gig page into structured data.
 * Pure function, no side effects. Handles missing data with explicit nulls.
 */

import {
  stripMarkdown,
  parsePrice,
  parseRating,
  parseStarBreakdown,
  parseSubScores,
  extractSection,
} from './utils';

// ── Types ──────────────────────────────────────────────────────────────────

export interface ParsedPackage {
  tier: 'basic' | 'standard' | 'premium';
  badgeName: string | null;
  price: number | null;
  priceWithFees: number | null;
  deliveryDaysText: string | null;
  revisions: string | null;
  items: string | null;
  concepts: string | null;
  features: Record<string, boolean>;
  descriptionText: string | null;
}

export interface ParsedReview {
  buyer: string | null;
  country: string | null;
  stars: number | null;
  ageText: string | null;
  text: string | null;
  pricePaid: string | null;
  durationText: string | null;
  sellerResponse: string | null;
  hasFiles: boolean;
  files: string[];
}

export interface ParsedMoreFromSeller {
  slug: string;
  title: string;
  rating: number | null;
  reviewsCount: number | null;
  fromPrice: number | null;
}

export interface ParsedSeller {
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
}

export interface ParsedGig {
  username: string;
  slug: string;
  title: string;
  description: string | null;
  categoryPath: string[];
  labelTypes: string[];
  rating: number | null;
  reviewsCount: number;
  starBreakdown: Record<string, number>;
  subScores: { communication?: number; quality?: number; value?: number } | null;
  priceWithFees: number | null;
  media: { images: number; hasVideo: boolean; pdfSamples: string[] };
  packages: ParsedPackage[];
  faqs: { question: string; answer: string }[];
  tags: string[] | 'not displayed';
  reviews: ParsedReview[];
  moreFromSeller: ParsedMoreFromSeller[];
  seller: ParsedSeller;
}

// ── Main Parser ────────────────────────────────────────────────────────────

export function parseGigMarkdown(markdown: string): ParsedGig {
  const username = parseUsername(markdown);
  const slug = parseSlug(markdown, username);

  return {
    username,
    slug,
    title: parseTitle(markdown),
    description: parseDescription(markdown),
    categoryPath: parseCategoryPath(markdown),
    labelTypes: parseLabelTypes(markdown),
    rating: parseGigRating(markdown),
    reviewsCount: parseReviewsCount(markdown),
    starBreakdown: parseGigStarBreakdown(markdown),
    subScores: parseGigSubScores(markdown),
    priceWithFees: parsePriceWithFees(markdown),
    media: parseMedia(markdown),
    packages: parsePackages(markdown),
    faqs: parseFaqs(markdown),
    tags: parseTags(markdown),
    reviews: parseReviews(markdown),
    moreFromSeller: parseMoreFromSeller(markdown, username),
    seller: parseSellerFromGig(markdown),
  };
}

// ── Individual Parsers ─────────────────────────────────────────────────────

function parseUsername(md: string): string {
  // From title: "Username: I will ..."
  const titleMatch = md.match(/Title:\s*(\w+):\s*I will/i);
  if (titleMatch) return titleMatch[1].toLowerCase();

  // From URL: fiverr.com/username/slug
  const urlMatch = md.match(/fiverr\.com\/([a-zA-Z0-9_]+)\//);
  if (urlMatch) return urlMatch[1].toLowerCase();

  return '';
}

function parseSlug(md: string, username: string): string {
  // From URL Source line
  const urlMatch = md.match(new RegExp(`fiverr\\.com/${username}/([a-z0-9-]+)`, 'i'));
  if (urlMatch) return urlMatch[1];
  return '';
}

function parseTitle(md: string): string {
  // "Title: Username: I will <title> for $N on fiverr.com"
  const match = md.match(/Title:\s*\w+:\s*I will\s+(.*?)\s+for\s+\$/i);
  if (match) return match[1].trim();
  return md.match(/^(?:#+[ \t]+)?I will[ \t]+(.+)$/im)?.[1].trim() ?? '';
}

function parseDescription(md: string): string | null {
  const plainText = md.split(/^About this gig[ \t]*\r?$/im)[1];
  const section = extractSection(md, '## About this gig') ||
    plainText?.split(/^(?:Get to know .+|Compare packages|FAQ|Related tags|Reviews)[ \t]*\r?$/im)[0];
  if (!section) return null;

  // Clean but preserve line breaks for display
  return (
    section
      .replace(/!\[Image \d+:.*?\]\(.*?\)/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\*\*/g, '')
      .replace(/\+ See More/g, '')
      .trim() || null
  );
}

function parseCategoryPath(md: string): string[] {
  // Breadcrumb: 1. Home 2. / 3. [Graphics & Design](...) 4. / 5. [Packaging & Label Design](...)
  const categories: string[] = [];
  const catPattern = /\[([^\]\n]+)\]\([^()\n]*source=gig_\w*category_link\)/g;
  let match;
  while ((match = catPattern.exec(md)) !== null) {
    categories.push(match[1].trim());
  }
  return categories;
}

function parseLabelTypes(md: string): string[] {
  // Look for "Label type" section with bullet items
  const labelSection = md.match(/\*\s+Label type\s*\n((?:\s+\*\s+.*\n?)*)/);
  if (!labelSection) return [];

  const types: string[] = [];
  const itemPattern = /\*\s+(.+)/g;
  let match;
  while ((match = itemPattern.exec(labelSection[1])) !== null) {
    types.push(stripMarkdown(match[1].trim()));
  }
  return types;
}

function parseGigRating(md: string): number | null {
  // Look for the reviews section rating: "## N reviews for this Gig\n**4.2**"
  // or standalone "**4.2**\n\n5 Stars"
  const reviewSection = md.match(/## \d+ reviews? for this Gig\s*\n\*\*(\d+(?:\.\d+)?)\*\*/);
  if (reviewSection) return parseFloat(reviewSection[1]);

  // Fallback: look for rating near star breakdown
  const ratingMatch = md.match(/Reviews\s*\n+\*\*(\d+(?:\.\d+)?)\*\*\s*\n+5 Stars/);
  if (ratingMatch) return parseFloat(ratingMatch[1]);

  return null;
}

function parseReviewsCount(md: string): number {
  // "## 12 reviews for this Gig"
  const match = md.match(/##\s*(\d+)\s*reviews?\s*for this Gig/i);
  if (match) return parseInt(match[1], 10);

  // Fallback: "(12 reviews)" pattern
  const altMatch = md.match(/\*\*\d+(?:\.\d+)?\*\*\s*\((\d+)\s*reviews?\)/);
  if (altMatch) return parseInt(altMatch[1], 10);

  return 0;
}

function parseGigStarBreakdown(md: string): Record<string, number> {
  return parseStarBreakdown(md);
}

function parseGigSubScores(md: string): { communication?: number; quality?: number; value?: number } | null {
  return parseSubScores(md);
}

function parsePriceWithFees(md: string): number | null {
  // "$8.78\n\nService fees included" or "$14.05\n\nService fees included"
  const match = md.match(/\$(\d+(?:\.\d+)?)\s*\n\s*\n?\s*Service fees included/);
  if (match) return parseFloat(match[1]);
  return null;
}

function parseMedia(md: string): { images: number; hasVideo: boolean; pdfSamples: string[] } {
  const images = (md.match(/!\[Image \d+:/g) || []).length;
  const aboutIdx = md.indexOf('## About this gig');
  const hasVideo = /video/i.test(md.substring(0, aboutIdx === -1 ? md.length : aboutIdx));

  // PDF samples from delivery asset URLs
  const pdfSamples: string[] = [];
  const pdfPattern = /attachments\/delivery\/asset\/[^/]+\/([^")\s]+\.pdf)/g;
  let match;
  while ((match = pdfPattern.exec(md)) !== null) {
    if (!pdfSamples.includes(match[1])) {
      pdfSamples.push(match[1]);
    }
  }

  return { images, hasVideo, pdfSamples };
}

// ── Packages ───────────────────────────────────────────────────────────────

/** Split a markdown table row into cells, preserving empty ones. */
function splitRow(row: string): string[] {
  let s = row.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((c) => c.trim());
}

/**
 * The package table is located by its header row rather than by the
 * "## Compare packages" heading — Fiverr sometimes renders unrelated gig cards
 * directly under that heading, and sometimes omits the heading altogether.
 *
 * Cell splitting must PRESERVE empty cells: the per-package description row
 * has an empty first column, which is how we recognise it.
 */
function parsePackages(md: string): ParsedPackage[] {
  const headerMatch = md.match(/^[ \t]*\|[ \t]*Package[ \t]*\|[^\n]*$/m);
  if (!headerMatch) return [];

  const headerLine = headerMatch[0];
  const startIdx = md.indexOf(headerLine);

  // Body = the run of consecutive lines that start with '|'.
  const lines: string[] = [];
  for (const line of md.substring(startIdx).split(/\r?\n/)) {
    if (line.trimStart().startsWith('|')) lines.push(line);
    else if (lines.length > 0) break;
  }

  const tierHeaders = splitRow(headerLine).slice(1);
  const tierNames: Array<'basic' | 'standard' | 'premium'> = ['basic', 'standard', 'premium'];

  const packages: ParsedPackage[] = [];
  for (let i = 0; i < tierHeaders.length && i < 3; i++) {
    const header = tierHeaders[i];
    // "$5 **Basic****Silver**" → badgeName "Silver"
    const badgeMatch = header.match(/\*\*(?:Basic|Standard|Premium)\*\*[ \t]*\*\*([^*]+)\*\*/i);

    packages.push({
      tier: tierNames[i],
      badgeName: badgeMatch ? badgeMatch[1].trim() : null,
      price: parsePrice(header),
      priceWithFees: null,
      deliveryDaysText: null,
      revisions: null,
      items: null,
      concepts: null,
      features: {},
      descriptionText: null,
    });
  }

  for (const row of lines) {
    if (row === headerLine) continue;
    if (/^[ \t]*\|[ \t]*:?-+[ \t]*\|/.test(row)) continue; // separator row

    const cells = splitRow(row);
    if (cells.length < 2) continue;

    const label = cells[0].toLowerCase();
    const values = cells.slice(1);

    // An empty first cell followed by long text is the description row.
    if (label === '') {
      for (let i = 0; i < packages.length && i < values.length; i++) {
        if (values[i] && values[i].length > 10) {
          packages[i].descriptionText = stripMarkdown(values[i]);
        }
      }
      continue;
    }

    if (label === 'total') continue; // price already read from the header

    for (let i = 0; i < packages.length && i < values.length; i++) {
      const raw = values[i];
      const value = stripMarkdown(raw);

      if (label === 'revisions') {
        packages[i].revisions = value || null;
      } else if (label === 'delivery time') {
        // Strip an express surcharge annotation such as "1 day (+$20)".
        packages[i].deliveryDaysText = value.replace(/\s*\(\+\$\d+\)/g, '').trim() || null;
      } else if (label.includes('number of items') || label === 'items') {
        packages[i].items = value || null;
      } else if (label.includes('design concepts') || label === 'concepts') {
        packages[i].concepts = value || null;
      } else {
        packages[i].features[stripMarkdown(cells[0])] =
          raw.includes('✔') || raw.includes('✓') || (raw.trim() !== '' && raw.trim() !== '-');
      }
    }
  }

  // The sidebar fee-inclusive price belongs to the selected (basic) tier.
  const feesPrice = parsePriceWithFees(md);
  if (feesPrice !== null && packages.length > 0) {
    packages[0].priceWithFees = feesPrice;
  }

  return packages;
}

// ── FAQ ────────────────────────────────────────────────────────────────────

/** Lines that mark the end of the FAQ block. */
const FAQ_TERMINATORS: RegExp[] = [
  /^Reviews$/i,
  /^Helpful\?/i,
  /^Only show reviews/i,
  /^Sort By$/i,
  /^Most relevant$/i,
  /^Show (More|all)/i,
  /^#{1,6}\s/,
  /^!\[Image/i,
  /^\[!\[Image/i,
  /^\(\d+\)$/,
  /^\d+\s+Stars?\(/i,
  /^\*   Seller communication/i,
];

function parseFaqs(md: string): { question: string; answer: string }[] {
  const heading = md.match(/^##[ \t]*FAQ[ \t]*$/m);
  if (!heading || heading.index === undefined) return [];

  const after = md.substring(heading.index + heading[0].length);

  // Collect the contiguous run of non-blank lines that make up the Q/A pairs.
  // Without this bound, "Helpful?" lines from the reviews below would be
  // mistaken for questions.
  const lines: string[] = [];
  for (const raw of after.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (FAQ_TERMINATORS.some((t) => t.test(line))) break;
    lines.push(line);
  }

  const faqs: { question: string; answer: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].endsWith('?')) continue;
    const question = stripMarkdown(lines[i]);
    const answer = i + 1 < lines.length ? stripMarkdown(lines[i + 1]) : '';
    if (question && answer) {
      faqs.push({ question, answer });
      i++; // consume the answer line
    }
  }

  return faqs;
}

// ── Tags ───────────────────────────────────────────────────────────────────

function parseTags(md: string): string[] | 'not displayed' {
  const heading = md.match(/^##[ \t]*Related tags[ \t]*$/m);
  if (!heading || heading.index === undefined) return 'not displayed';

  const after = md.substring(heading.index + heading[0].length);
  const tagLine =
    /^\*[ \t]+\[([^\]]+)\]\(https:\/\/(?:www\.)?fiverr\.com\/(?:gigs|categories)\/[^)]*\)$/;

  // Tags are a contiguous bullet run. Without this bound we would also swallow
  // the page footer's category links, which use the same URL shape.
  const tags: string[] = [];
  for (const raw of after.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      if (tags.length) break;
      continue;
    }
    const match = line.match(tagLine);
    if (!match) break;
    tags.push(match[1].trim());
  }

  return tags.length > 0 ? tags : 'not displayed';
}

// ── Reviews ────────────────────────────────────────────────────────────────

const AGE_UNIT = '(?:second|minute|hour|day|week|month|year)s?';

function parseReviews(md: string): ParsedReview[] {
  const heading = md.match(/^##[ \t]*\d+[ \t]*reviews?[ \t]*for this Gig/im);
  if (!heading || heading.index === undefined) return [];

  const rest = md.substring(heading.index);
  const nextHeading = rest.search(/\n##[ \t]/);
  const section = nextHeading === -1 ? rest : rest.substring(0, nextHeading);

  // A review starts with a bullet carrying the buyer initial and either the
  // username + flag on the same line, or an avatar image on the next line:
  //   "*   T thegoodguy44 ![Image 13: US](...)"   or   "*   S\n\n![Image 27: ...]"
  // Sub-score bullets ("*   Seller communication level **5**") must not match.
  const marker =
    /\n[ \t]*\*[ \t]+[A-Z](?:[ \t]+[A-Za-z0-9_.]+[ \t]+!\[Image|[ \t]*\r?\n[ \t]*\r?\n?[ \t]*!\[Image)/g;

  const starts: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = marker.exec(section)) !== null) {
    starts.push(match.index);
  }

  const reviews: ParsedReview[] = [];
  for (let i = 0; i < starts.length; i++) {
    const end = i + 1 < starts.length ? starts[i + 1] : section.length;
    const review = parseReviewBlock(section.substring(starts[i], end));
    if (review) reviews.push(review);
  }

  return reviews;
}

function parseReviewBlock(block: string): ParsedReview | null {
  // Buyer: the token sitting immediately before the flag image.
  const buyerMatch =
    block.match(/([A-Za-z0-9_.]+)[ \t]+!\[Image[^\]]*\][ \t]*\([^)]*flags/) ??
    block.match(/([A-Za-z0-9_.]+)[ \t]+!\[Image \d+:\s*[A-Z]{2}\]/);
  const buyer = buyerMatch ? buyerMatch[1] : null;

  // Country: the full name printed under the flag image, else the flag code.
  const flagCode = block.match(/!\[Image \d+:\s*([A-Z]{2})\]/);
  const countryName = block.match(/flags\/[^)]*\)[ \t]*\r?\n[ \t]*([A-Za-z][A-Za-z .'-]*)/);
  const country = countryName ? countryName[1].trim() : flagCode ? flagCode[1] : null;

  // Stars: the bold number on the country line.
  const starsMatch = block.match(/\*\*(\d+(?:\.\d+)?)\*\*/);
  const stars = starsMatch ? parseFloat(starsMatch[1]) : null;

  // Age + review text: "6 months ago <text>  $50"
  const ageMatch = block.match(new RegExp(`(\\d+[ \\t]+${AGE_UNIT}[ \\t]+ago)`, 'i'));
  const ageText = ageMatch ? ageMatch[1].replace(/[ \t]+/g, ' ') : null;

  let text: string | null = null;
  if (ageMatch) {
    const rest = block.substring(block.indexOf(ageMatch[0]) + ageMatch[0].length);
    const stop = rest.search(/\$[\d,]+|Helpful\?|\r?\n/);
    text = stripMarkdown(stop === -1 ? rest : rest.substring(0, stop)).trim() || null;
  }

  // Price paid: "$50\n\nPrice"
  const priceMatch = block.match(/\$([\d,]+(?:\.\d+)?)\s*\n?\s*Price/);
  const pricePaid = priceMatch ? `$${priceMatch[1]}` : null;

  // Duration: "4 days\n\nDuration"
  const durationMatch = block.match(
    new RegExp(`(\\d+[ \\t]+${AGE_UNIT})\\s*\\n?\\s*Duration`, 'i')
  );
  const durationText = durationMatch ? durationMatch[1].replace(/[ \t]+/g, ' ') : null;

  // Seller response
  const responseMatch = block.match(/Seller'?s? Response\s+([\s\S]*?)(?:Helpful\?|$)/i);
  const sellerResponse = responseMatch ? stripMarkdown(responseMatch[1].trim()) : null;

  // Files: cloudinary delivery asset URLs
  const files: string[] = [];
  const filePattern = /attachments\/delivery\/asset\/[^/]+\/([^")\s]+)/g;
  let fileMatch: RegExpExecArray | null;
  while ((fileMatch = filePattern.exec(block)) !== null) {
    if (!files.includes(fileMatch[1])) files.push(fileMatch[1]);
  }

  if (!buyer && !text) return null;

  return {
    buyer,
    country,
    stars,
    ageText,
    text,
    pricePaid,
    durationText,
    sellerResponse,
    hasFiles: files.length > 0,
    files,
  };
}

// ── More from seller ───────────────────────────────────────────────────────

function parseMoreFromSeller(md: string, username: string): ParsedMoreFromSeller[] {
  const results: ParsedMoreFromSeller[] = [];

  // Pattern: links to /fiverr.com/username/slug followed by rating and price
  const gigCardPattern = new RegExp(
    `\\[I will ([^\\]]+)\\]\\(https://www\\.fiverr\\.com/${username}/([a-z0-9-]+)\\?[^)]*context_referrer=gig_page[^)]*\\)` +
      `[\\s\\S]*?\\*\\*(\\d+(?:\\.\\d+)?)\\*\\*\\((\\d+)\\)` +
      `[\\s\\S]*?From\\$(\\d+)`,
    'g'
  );

  let match;
  while ((match = gigCardPattern.exec(md)) !== null) {
    const slug = match[2];
    // Deduplicate
    if (!results.find((r) => r.slug === slug)) {
      results.push({
        slug,
        title: stripMarkdown(match[1]),
        rating: parseFloat(match[3]),
        reviewsCount: parseInt(match[4], 10),
        fromPrice: parseInt(match[5], 10),
      });
    }
  }

  return results;
}

// ── Seller (gig-page sidebar) ──────────────────────────────────────────────

function parseSellerFromGig(md: string): ParsedSeller {
  // Display name: "## Get to know <Name>"
  const nameMatch = md.match(/## Get to know\s+(.+)/);
  const displayName = nameMatch ? stripMarkdown(nameMatch[1]) : null;

  // Title: line after the display name repetition, like "Graphic Design Expert"
  const titleMatch = md.match(/## Get to know[\s\S]*?\n\n([A-Z][^\n*#]+)\n/);
  let title: string | null = null;
  if (titleMatch) {
    const candidate = stripMarkdown(titleMatch[1]);
    // Filter out non-title lines
    if (
      candidate &&
      !candidate.startsWith('Level') &&
      !candidate.startsWith('Contact') &&
      !candidate.includes('**') &&
      candidate.length < 100
    ) {
      title = candidate;
    }
  }

  // Level: "Level 1" or "Level 2" etc.
  const levelMatch = md.match(/\bLevel\s+(\d)\b/);
  const level = levelMatch ? `Level ${levelMatch[1]}` : null;

  // Profile rating: **4.8**(229) — the one near "Get to know"
  const sellerSection = md.substring(Math.max(md.indexOf('## Get to know'), 0));
  const profileRating = parseRating(sellerSection);

  // Country: "From**Bangladesh**"
  const countryMatch = md.match(/From\*\*([^*]+)\*\*/);
  const country = countryMatch ? countryMatch[1] : null;

  // Member since: "Member since**Nov 2017**"
  const sinceMatch = md.match(/Member since\*\*([^*]+)\*\*/);
  const memberSince = sinceMatch ? sinceMatch[1] : null;

  // Avg response: "Avg. response time**1 hour**"
  const responseMatch = md.match(/Avg\.\s*response time\*\*([^*]+)\*\*/);
  const avgResponse = responseMatch ? responseMatch[1] : null;

  // Last delivery: "Last delivery**3 weeks**"
  const deliveryMatch = md.match(/Last delivery\*\*([^*]+)\*\*/);
  const lastDelivery = deliveryMatch ? deliveryMatch[1] : null;

  // Languages: "**Bengali, English, Hindi**"
  const langMatch = md.match(/Languages\s*\n\s*\n\*\*([^*]+)\*\*/);
  const languages = langMatch
    ? langMatch[1].split(',').map((l) => l.trim()).filter(Boolean)
    : [];

  // Bio: text block after "Get to know" section, after languages
  let bio: string | null = null;
  const bioSection = extractSection(md, '## Get to know');
  if (bioSection) {
    // Find the bio text — it's the long paragraph after languages
    const bioMatch = bioSection.match(
      /\*\*[^*]+\*\*\s*\n\s*\n((?:(?!\*\*Among|\+ See|Contact me).)+)/s
    );
    if (bioMatch) {
      bio = stripMarkdown(bioMatch[1]).trim() || null;
    }
  }

  // Hourly rate: "**$7.39**/hour"
  const hourlyMatch = md.match(/\*\*\$([0-9.]+)\*\*\/hour/);
  const hourlyRate = hourlyMatch ? `$${hourlyMatch[1]}` : null;

  // Clients: "Among my clients" section
  const clients: string[] = [];
  const clientPattern = /!\[Image \d+:\s*([^\]]+)\]/g;
  const clientSection = md.match(/Among my clients[\s\S]*?(?=\n## |\n\[)/);
  if (clientSection) {
    let clientMatch;
    while ((clientMatch = clientPattern.exec(clientSection[0])) !== null) {
      const name = clientMatch[1].trim();
      if (name && !name.startsWith('Image') && name.length < 50 && !clients.includes(name)) {
        clients.push(name);
      }
    }
  }

  return {
    displayName,
    title,
    level,
    rating: profileRating?.rating ?? null,
    reviewsCount: profileRating?.reviewsCount ?? null,
    country,
    memberSince,
    avgResponse,
    lastDelivery,
    languages,
    bio,
    hourlyRate,
    clients,
  };
}
