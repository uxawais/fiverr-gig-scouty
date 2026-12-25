import { NextResponse } from 'next/server';
import { isRecordId } from '@/lib/record-id';
import { badRequest, notFound, apiError } from '@/lib/api';
import { getDb } from '@/db';
import { sellers } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { fetchFiverrPage, sellerProfileUrl } from '@/lib/jina';
import { readSellerProfile } from '@/lib/parser/seller-parser';
import { upsertSeller, logFetch } from '@/lib/store';
import { FetchError } from '@/lib/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/sellers/deep-scan  { sellerId: string }
 *
 * Read the seller profile and return its visible catalog cards.
 */
export async function POST(request: Request) {
  let body: { sellerId?: unknown };
  try {
    body = await request.json();
  } catch {
    return badRequest('Request body must be JSON.');
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return badRequest('Request body must be a JSON object.');
  }

  const sellerId = typeof body.sellerId === 'string' ? body.sellerId : '';
  if (!sellerId) return badRequest('sellerId is required.');
  if (!isRecordId(sellerId)) return badRequest('Invalid seller ID.');

  let seller;
  try {
    [seller] = await getDb().select().from(sellers).where(eq(sellers.id, sellerId)).limit(1);
  } catch (error) {
    return apiError(error);
  }
  if (!seller) return notFound('Seller not found.');

  const url = sellerProfileUrl(seller.username);
  const startedAt = Date.now();

  try {
    const { markdown } = await fetchFiverrPage(url);
    const profile = readSellerProfile(markdown, seller.username);
    await upsertSeller(profile);

    await logFetch({
      targetType: 'seller',
      target: url,
      source: 'proxy',
      status: 'ok',
      durationMs: Date.now() - startedAt,
    });

    const gigs = profile.gigCatalog.map((g) => ({
      slug: g.slug,
      title: g.title,
      rating: g.rating,
      reviewsCount: g.reviewsCount,
      fromPrice: g.fromPrice,
      url: `https://www.fiverr.com/${seller.username}/${g.slug}`,
    }));

    return NextResponse.json({ sellerId, username: seller.username, gigs });
  } catch (error) {
    const message = error instanceof FetchError ? error.message : 'Could not load the catalog.';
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
