import { NextResponse } from 'next/server';
import { requireSession, unauthorized, badRequest, notFound, apiError } from '@/lib/api';
import { db } from '@/db';
import { sellers } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { fetchFiverrPage, sellerProfileUrl } from '@/lib/jina';
import { parseSellerMarkdown } from '@/lib/parser/seller-parser';
import { upsertSeller, logFetch } from '@/lib/store';
import { errorToCode } from '@/lib/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/sellers/deep-scan  { sellerId: string }
 *
 * Returns ONLY the seller's gig URL list. The client then loops
 * POST /api/analyze per gig with a progress bar, which keeps every request
 * short enough to avoid serverless timeouts (no workers, no cron).
 */
export async function POST(request: Request) {
  if (!(await requireSession())) return unauthorized();

  let body: { sellerId?: unknown };
  try {
    body = await request.json();
  } catch {
    return badRequest('Request body must be JSON.');
  }

  const sellerId = typeof body.sellerId === 'string' ? body.sellerId : '';
  if (!sellerId) return badRequest('sellerId is required.');

  const rows = await db.select().from(sellers).where(eq(sellers.id, sellerId)).limit(1);
  const seller = rows[0];
  if (!seller) return notFound('Seller not found.');

  const url = sellerProfileUrl(seller.username);
  const startedAt = Date.now();

  try {
    const { markdown } = await fetchFiverrPage(url);
    const profile = parseSellerMarkdown(markdown, seller.username);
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
    const message = error instanceof Error ? error.message : 'Deep scan failed.';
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
