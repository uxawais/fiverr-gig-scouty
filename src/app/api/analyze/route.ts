import { NextResponse } from 'next/server';
import { requireSession, unauthorized, badRequest, apiError } from '@/lib/api';
import {
  normalizeFiverrUrl,
  parseFiverrTarget,
  fetchFiverrPage,
  gigUrl,
} from '@/lib/jina';
import { parseGigMarkdown } from '@/lib/parser/gig-parser';
import type { ParsedSellerProfile } from '@/lib/parser/seller-parser';
import { saveGig, upsertSeller, findFreshGig, logFetch } from '@/lib/store';
import { getSettings } from '@/lib/settings';
import { errorToCode } from '@/lib/errors';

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
  if (!(await requireSession())) return unauthorized();

  let body: { urls?: unknown; force?: unknown };
  try {
    body = await request.json();
  } catch {
    return badRequest('Request body must be JSON.');
  }

  if (!Array.isArray(body.urls) || body.urls.length === 0) {
    return badRequest('Provide at least one Fiverr gig URL.');
  }
  if (body.urls.length > 25) {
    return badRequest('Please analyse at most 25 URLs at a time.');
  }

  const force = body.force === true;
  const { cacheTtlHours } = await getSettings();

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
        error: 'That looks like a seller profile, not a gig. Use Seller lookup instead.',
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
        console.error('[analyze] cache lookup failed:', error);
        // Fall through to a live fetch.
      }
    }

    // ── Live path ─────────────────────────────────────────────────────────
    const startedAt = Date.now();
    try {
      const { markdown } = await fetchFiverrPage(gigUrl(username, slug));
      const parsed = parseGigMarkdown(markdown);

      if (!parsed.username || !parsed.slug) {
        throw new Error('Could not identify the gig in the page content.');
      }

      // Keep the seller record in sync with what the gig page shows.
      const sellerProfile: ParsedSellerProfile = {
        username: parsed.username,
        displayName: parsed.seller.displayName,
        title: parsed.seller.title,
        level: parsed.seller.level,
        rating: parsed.seller.rating,
        reviewsCount: parsed.seller.reviewsCount,
        country: parsed.seller.country,
        memberSince: parsed.seller.memberSince,
        avgResponse: parsed.seller.avgResponse,
        lastDelivery: parsed.seller.lastDelivery,
        languages: parsed.seller.languages ?? [],
        bio: parsed.seller.bio,
        hourlyRate: parsed.seller.hourlyRate,
        clients: parsed.seller.clients ?? [],
        gigCatalog: [],
      };
      await upsertSeller(sellerProfile);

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
      const message = error instanceof Error ? error.message : 'Fetch failed.';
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
