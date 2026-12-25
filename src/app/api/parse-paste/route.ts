import { NextResponse } from 'next/server';
import { badRequest, apiError } from '@/lib/api';
import { parseGigMarkdown } from '@/lib/parser/gig-parser';
import { readSellerProfile } from '@/lib/parser/seller-parser';
import { normalizeFiverrUrl, parseFiverrTarget } from '@/lib/jina';
import { saveGig, upsertSeller, logFetch } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/parse-paste  { rawText: string, url?: string, kind?: 'gig'|'seller' }
 *
 * Runs the parser over text the operator pasted in. Zero network calls — this
 * is the documented fallback for when the reader proxy cannot serve a page.
 * The import is recorded in fetchLog with source='paste'.
 */
export async function POST(request: Request) {
  let body: { rawText?: unknown; url?: unknown; kind?: unknown };
  try {
    body = await request.json();
  } catch {
    return badRequest('Request body must be JSON.');
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return badRequest('Request body must be a JSON object.');
  }

  const rawText = typeof body.rawText === 'string' ? body.rawText : '';
  if (rawText.trim().length < 200) {
    return badRequest('Paste the full page content (at least 200 characters).');
  }

  const urlInput = typeof body.url === 'string' ? body.url.trim() : '';
  let username: string | null = null;
  let slug: string | null = null;

  if (urlInput) {
    try {
      const normalized = normalizeFiverrUrl(urlInput);
      ({ username, slug } = parseFiverrTarget(normalized));
    } catch {
      return badRequest('That URL is not a valid Fiverr address.');
    }
  }

  const startedAt = Date.now();
  const kind = body.kind === 'seller' ? 'seller' : 'gig';

  try {
    if (kind === 'seller') {
      const profile = readSellerProfile(rawText, username ?? undefined);
      const resolved = profile.username || username;
      if (!resolved) {
        return badRequest('Could not identify the seller — include the profile URL.');
      }
      const sellerId = await upsertSeller({ ...profile, username: resolved });

      await logFetch({
        targetType: 'seller',
        target: `https://www.fiverr.com/${resolved}`,
        source: 'paste',
        status: 'ok',
        durationMs: Date.now() - startedAt,
      });

      return NextResponse.json({
        kind: 'seller',
        seller: { ...profile, username: resolved, id: sellerId },
        gigUrls: profile.gigCatalog.map((g) => ({
          slug: g.slug,
          title: g.title,
          rating: g.rating,
          reviewsCount: g.reviewsCount,
          fromPrice: g.fromPrice,
          url: `https://www.fiverr.com/${resolved}/${g.slug}`,
        })),
      });
    }

    const parsed = parseGigMarkdown(rawText);
    // An explicit URL wins; otherwise trust what the document declares.
    const finalUsername = username || parsed.username;
    const finalSlug = slug || parsed.slug;

    if (!finalUsername || !finalSlug) {
      return badRequest(
        'Could not work out which gig this is. Add the gig URL so it can be stored correctly.'
      );
    }

    if (!parsed.description && !parsed.packages.length && !parsed.reviews.length) {
      return badRequest('No gig details found. Include the About this gig section or the full reader Markdown.');
    }
    if (urlInput && (!username || !slug)) {
      return badRequest('Include the complete gig URL with both the username and gig name.');
    }
    const saved = await saveGig({ ...parsed, username: finalUsername, slug: finalSlug });

    await logFetch({
      targetType: 'gig',
      target: `https://www.fiverr.com/${finalUsername}/${finalSlug}`,
      source: 'paste',
      status: 'ok',
      durationMs: Date.now() - startedAt,
    });

    return NextResponse.json({
      kind: 'gig',
      gigId: saved.gigId,
      url: `https://www.fiverr.com/${finalUsername}/${finalSlug}`,
      status: saved.isFirstSnapshot ? 'fresh' : saved.changeCount > 0 ? 'updated' : 'fresh',
      changeCount: saved.changeCount,
      isFirstSnapshot: saved.isFirstSnapshot,
    });
  } catch (error) {
    return apiError(error);
  }
}
