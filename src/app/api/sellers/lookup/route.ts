import { NextResponse } from 'next/server';
import { badRequest, apiError } from '@/lib/api';
import { fetchFiverrPage, sellerProfileUrl } from '@/lib/jina';
import { readSellerProfile } from '@/lib/parser/seller-parser';
import { upsertSeller, logFetch } from '@/lib/store';
import { FetchError } from '@/lib/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/sellers/lookup  { username: string, force?: boolean }
 *
 * Normalises the username to https://www.fiverr.com/{username}, fetches it
 * through the reader proxy, and returns the profile plus the gig catalog
 * parsed from the profile page's gig cards.
 */
export async function POST(request: Request) {
  let body: { username?: unknown };
  try {
    body = await request.json();
  } catch {
    return badRequest('Request body must be JSON.');
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return badRequest('Request body must be a JSON object.');
  }

  const raw = typeof body.username === 'string' ? body.username.trim() : '';
  const username = sanitizeUsername(raw);
  if (!username) {
    return badRequest('Enter a Fiverr username (letters, numbers and underscores only).');
  }

  const url = sellerProfileUrl(username);
  const startedAt = Date.now();

  try {
    const { markdown } = await fetchFiverrPage(url);
    const profile = readSellerProfile(markdown, username);
    const sellerId = await upsertSeller(profile);

    await logFetch({
      targetType: 'seller',
      target: url,
      source: 'proxy',
      status: 'ok',
      durationMs: Date.now() - startedAt,
    });

    return NextResponse.json({
      seller: { ...profile, id: sellerId },
      gigUrls: profile.gigCatalog.map((g) => ({
        slug: g.slug,
        title: g.title,
        rating: g.rating,
        reviewsCount: g.reviewsCount,
        fromPrice: g.fromPrice,
        url: `https://www.fiverr.com/${username}/${g.slug}`,
      })),
    });
  } catch (error) {
    const message = error instanceof FetchError ? error.message : 'Lookup failed.';
    await logFetch({
      targetType: 'seller',
      target: url,
      source: 'proxy',
      status: 'error',
      error: message,
      durationMs: Date.now() - startedAt,
    });
    return apiError(error);
  }
}

/** Accept a bare username or any Fiverr URL that points at one. */
function sanitizeUsername(raw: string): string {
  let value = raw.trim().replace(/^@/, '');
  if (!value) return '';

  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (url.hostname === 'fiverr.com' || url.hostname.endsWith('.fiverr.com')) {
      value = url.pathname.split('/').filter(Boolean)[0] ?? '';
    }
  } catch {
    // Not a URL — treat the input as a bare username.
  }

  value = value.split(/[/?#]/)[0];
  return /^[A-Za-z0-9_]{1,64}$/.test(value) ? value.toLowerCase() : '';
}
