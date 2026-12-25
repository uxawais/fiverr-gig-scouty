/**
 * Reader-proxy client.
 *
 * HARD RULE (PROMPT.md §3): every byte of Fiverr data is fetched SERVER-SIDE
 * through https://r.jina.ai/{full-fiverr-url}. This module is the only place in
 * the codebase that talks to the network for Fiverr content. There is no
 * direct call to fiverr.com anywhere, and no detection-evasion behaviour of
 * any kind — on failure we surface a structured error and let the operator
 * fall back to pasting the page content manually.
 */

import { FetchError } from './errors';
import { getSettings } from './settings';
import { withRateLimit } from './rate-limit';

const PROXY_PREFIX = 'https://r.jina.ai/';
const TIMEOUT_MS = 45_000;

/** Below this length the page almost certainly rendered only partially. */
const MIN_USABLE_CHARS = 3_000;

function rejectBlockedPage(markdown: string): void {
  if (/Warning: Target URL returned error 403: Forbidden/i.test(markdown) ||
      (/It needs a human touch/i.test(markdown) && /Complete the task and we.ll get you right back into Fiverr/i.test(markdown))) {
    throw new FetchError(
      'proxy_error',
      'Fiverr blocked the reader. Copy the page text from your browser and use Paste page text.'
    );
  }
}

export interface ProxyResult {
  markdown: string;
  durationMs: number;
  attempts: number;
}

/** Validate and normalise a user-supplied Fiverr URL. */
export function normalizeFiverrUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new FetchError('invalid_url', 'URL is empty.');

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new FetchError('invalid_url', `"${raw}" is not a valid URL.`);
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'fiverr.com' && !host.endsWith('.fiverr.com')) {
    throw new FetchError('not_fiverr', 'Only fiverr.com URLs can be analysed.');
  }

  parsed.protocol = 'https:';
  if (parsed.hostname.toLowerCase() === 'fiverr.com') {
    parsed.hostname = 'www.fiverr.com';
  }
  parsed.hash = '';

  return parsed.toString();
}

/** Extract username + gig slug from a normalised Fiverr URL. */
export function parseFiverrTarget(url: string): { username: string | null; slug: string | null } {
  try {
    const path = new URL(url).pathname.split('/').filter(Boolean);
    if (path.length === 0) return { username: null, slug: null };
    if (path[0] === 'gigs' || path[0] === 'categories') return { username: null, slug: null };
    return { username: path[0], slug: path[1] ?? null };
  } catch {
    return { username: null, slug: null };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchOnce(fiverrUrl: string, apiKey: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const headers: Record<string, string> = {
      Accept: 'text/plain, text/markdown;q=0.9, */*;q=0.8',
      'User-Agent': 'FiverrGigScout/1.0 (+research tool)',
    };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const response = await fetch(`${PROXY_PREFIX}${fiverrUrl}`, {
      headers,
      signal: controller.signal,
      cache: 'no-store',
    });

    if (response.status === 401) {
      throw new FetchError(
        'proxy_error',
        'The reader denied the request (HTTP 401). Check the Jina API key in Settings if one is configured, or paste the page text instead.'
      );
    }

    if (response.status === 402) {
      throw new FetchError(
        'proxy_error',
        'The reader reports insufficient account balance (HTTP 402). Check the Jina account balance, or paste the Fiverr page text instead.'
      );
    }

    if (response.status === 403) {
      throw new FetchError(
        'proxy_error',
        'The reader denied access (HTTP 403). Paste the Fiverr page text instead.'
      );
    }

    if (response.status === 429) {
      throw new FetchError(
        'rate_limited',
        'The reader proxy is rate limiting us (HTTP 429). Wait a minute and retry, or add a Jina API key in Settings.',
        true
      );
    }

    if (!response.ok) {
      throw new FetchError(
        'proxy_error',
        `The reader proxy returned HTTP ${response.status}.`,
        response.status >= 500
      );
    }

    const markdown = await response.text();
    rejectBlockedPage(markdown);
    return markdown;
  } catch (error) {
    if (error instanceof FetchError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new FetchError('timeout', 'The reader proxy did not respond within 45 seconds.', true);
    }
    throw new FetchError(
      'proxy_error',
      error instanceof Error ? error.message : 'Unknown network error.',
      true
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch a Fiverr page through the reader proxy, under the rate limiter.
 * Retries exactly once (after 5s) when the page looks truncated, because
 * Fiverr renders inconsistently between requests.
 */
export async function fetchFiverrPage(fiverrUrl: string): Promise<ProxyResult> {
  const normalized = normalizeFiverrUrl(fiverrUrl);
  const { jinaApiKey, staggerMs } = await getSettings();
  const started = Date.now();

  let attempts = 0;
  let markdown = '';

  await withRateLimit(staggerMs, async () => {
    attempts += 1;
    markdown = await fetchOnce(normalized, jinaApiKey);
  });

  if (markdown.trim().length < MIN_USABLE_CHARS) {
    // Fiverr sometimes renders only a shell. One retry, then give up cleanly.
    await sleep(5_000);
    await withRateLimit(staggerMs, async () => {
      attempts += 1;
      markdown = await fetchOnce(normalized, jinaApiKey);
    });

    if (markdown.trim().length < MIN_USABLE_CHARS) {
      throw new FetchError(
        'truncated',
        'The reader proxy returned an incomplete page twice in a row. Try again later, or paste the page content instead.'
      );
    }
  }

  if (markdown.trim().length === 0) {
    throw new FetchError('empty_response', 'The reader proxy returned no content.');
  }

  return { markdown, durationMs: Date.now() - started, attempts };
}

/** Build the canonical profile URL for a seller username. */
export function sellerProfileUrl(username: string): string {
  return `https://www.fiverr.com/${username}`;
}

/** Build a canonical gig URL. */
export function gigUrl(username: string, slug: string): string {
  return `https://www.fiverr.com/${username}/${slug}`;
}
