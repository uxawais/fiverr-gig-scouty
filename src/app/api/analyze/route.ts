import { NextResponse } from 'next/server';
import { MAX_ANALYZE_URLS } from '@/lib/batches';
import { badRequest, apiError } from '@/lib/api';
import {
  normalizeFiverrUrl,
  parseFiverrTarget,
  fetchFiverrPage,
  gigUrl,
} from '@/lib/jina';
import { parseGigMarkdown } from '@/lib/parser/gig-parser';
import { saveGig, findFreshGig, logFetch } from '@/lib/store';
import { getSettings } from '@/lib/settings';
import { errorToCode, FetchError } from '@/lib/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface AnalyzeItem {
  url: string;
  status: 'fresh' | 'updated' | 'cached' | 'error';
  gigId?: string;
  code?: string;
  error?: string;
  changeCount?: number;
  isFirstSnapshot?: boolean;
  snapshotAgeHours?: number;
}

/**
 * POST /api/analyze  { urls: string[], force?: boolean }
 *
 * For each URL: validate host, dedupe, serve from the DB cache when the
 * snapshot is inside the TTL (zero network calls), otherwise fetch through the
 * reader proxy, parse, persist, snapshot and diff.
 */
export async function POST(request: Request) {
  let body: { urls?: unknown; force?: unknown };
  try {
    body = await request.json();
  } catch {
    return badRequest('Request body must be JSON.');
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return badRequest('Request body must be a JSON object.');
  }

  if (!Array.isArray(body.urls) || body.urls.length === 0) {
    return badRequest('Provide at least one Fiverr gig URL.');
  }
  if (body.urls.length > MAX_ANALYZE_URLS) {
    return badRequest(`Please analyse at most ${MAX_ANALYZE_URLS} URLs at a time.`);
  }

  const force = body.force === true;
  let cacheTtlHours: number;
  try {
    ({ cacheTtlHours } = await getSettings());
  } catch (error) {
    return apiError(error);
  }

  const results: AnalyzeItem[] = [];
  const seen = new Set<string>();

  // Sequential on purpose: the rate limiter serialises proxy calls anyway, and
  // this keeps each request short and predictable.
  for (const raw of body.urls) {
    if (typeof raw !== 'string' || !raw.trim()) continue;

    const original = raw.trim();
    let normalized: string;
    try {
      normalized = normalizeFiverrUrl(original);
    } catch (error) {
      results.push({
        url: original,
        status: 'error',
        code: errorToCode(error),
        error: error instanceof Error ? error.message : 'Invalid URL.',
      });
      continue;
    }

    if (seen.has(normalized)) continue; // dedupe
    seen.add(normalized);

    const { username, slug } = parseFiverrTarget(normalized);
    if (!username || !slug) {
      results.push({
        url: normalized,
        status: 'error',
        code: 'invalid_url',
        error: username
          ? 'That is a seller profile link, not a gig link. Paste it in the Seller field and select Find seller.'
          : 'Paste a full Fiverr gig link (seller/gig-name).',
      });
      continue;
    }

    // ── Cache path (zero network calls) ────────────────────────────────────
    if (!force) {
      try {
        const cached = await findFreshGig(username, slug, cacheTtlHours);
        if (cached) {
          await logFetch({
            targetType: 'gig',
            target: gigUrl(username, slug),
            source: 'cache',
            status: 'ok',
            durationMs: 0,
          });
          results.push({
            url: gigUrl(username, slug),
            status: 'cached',
            gigId: cached.id,
            snapshotAgeHours: Number(cached.snapshotAgeHours.toFixed(2)),
          });
          continue;
        }
      } catch (error) {
        return apiError(error);
      }
    }

    // ── Live path ─────────────────────────────────────────────────────────
    const startedAt = Date.now();
    try {
      const { markdown } = await fetchFiverrPage(gigUrl(username, slug));
      const parsed = parseGigMarkdown(markdown);

      if (parsed.username.toLowerCase() !== username.toLowerCase() || parsed.slug !== slug ||
          (!parsed.description && !parsed.packages.length && !parsed.reviews.length)) {
        throw new FetchError('truncated', 'The reader did not return details for this gig.');
      }

      const saved = await saveGig(parsed);

      await logFetch({
        targetType: 'gig',
        target: gigUrl(parsed.username, parsed.slug),
        source: 'proxy',
        status: 'ok',
        durationMs: Date.now() - startedAt,
      });

      results.push({
        url: gigUrl(parsed.username, parsed.slug),
        status: !saved.isFirstSnapshot && saved.changeCount > 0 ? 'updated' : 'fresh',
        gigId: saved.gigId,
        changeCount: saved.changeCount,
        isFirstSnapshot: saved.isFirstSnapshot,
      });
    } catch (error) {
      const message = error instanceof FetchError ? error.message : 'Could not save the gig. Check /api/health.';
      await logFetch({
        targetType: 'gig',
        target: gigUrl(username, slug),
        source: 'proxy',
        status: 'error',
        error: message,
        durationMs: Date.now() - startedAt,
      });
      results.push({
        url: gigUrl(username, slug),
        status: 'error',
        code: errorToCode(error),
        error: message,
      });
    }
  }

  return NextResponse.json({ results });
}
