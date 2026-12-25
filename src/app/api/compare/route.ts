import { NextResponse } from 'next/server';
import { isRecordId } from '@/lib/record-id';
import { badRequest, apiError } from '@/lib/api';
import { getDb } from '@/db';
import { deliveryLabel } from '@/lib/delivery';
import { gigs, sellers, packages as packagesTable, reviews as reviewsTable } from '@/db/schema';
import { eq, inArray, sql } from 'drizzle-orm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/compare?ids=a,b,c
 * Returns each gig with its packages, tags and review counts for the
 * side-by-side comparison table.
 */
export async function GET(request: Request) {
  const ids = (new URL(request.url).searchParams.get('ids') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (ids.length === 0) return badRequest('Provide at least one gig id.');
  if (ids.length > 6) return badRequest('Compare at most 6 gigs at a time.');
  if (!ids.every(isRecordId)) return badRequest('Invalid gig ID.');

  try {
    const db = getDb();
    const gigRows = await db
      .select({
        id: gigs.id,
        username: gigs.username,
        slug: gigs.slug,
        title: gigs.title,
        rating: gigs.rating,
        reviewsCount: gigs.reviewsCount,
        starBreakdown: gigs.starBreakdown,
        media: gigs.media,
        description: gigs.description,
        sellerName: sellers.displayName,
        sellerLevel: sellers.level,
        sellerCountry: sellers.country,
      })
      .from(gigs)
      .leftJoin(sellers, eq(gigs.sellerId, sellers.id))
      .where(inArray(gigs.id, ids));

    const pkgRows = await db
      .select()
      .from(packagesTable)
      .where(inArray(packagesTable.gigId, ids));

    // Review totals per gig, straight from the stored reviews.
    const reviewCounts = await db
      .select({ gigId: reviewsTable.gigId, count: sql<number>`count(*)::int` })
      .from(reviewsTable)
      .where(inArray(reviewsTable.gigId, ids))
      .groupBy(reviewsTable.gigId);

    const countByGig = new Map(reviewCounts.map((r) => [r.gigId, r.count]));

    // Preserve the order the caller asked for.
    const order = new Map(ids.map((id, i) => [id, i]));
    gigRows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

    const toNumber = (v: string | null): number | null => (v === null ? null : Number(v));

    return NextResponse.json({
      gigs: gigRows.map((g) => ({
        ...g,
        rating: toNumber(g.rating),
        storedReviewCount: countByGig.get(g.id) ?? 0,
        packages: pkgRows
          .filter((p) => p.gigId === g.id)
          .map((p) => ({
            tier: p.tier,
            badgeName: p.badgeName,
            price: toNumber(p.price),
            priceWithFees: toNumber(p.priceWithFees),
            deliveryDaysText: deliveryLabel(p.deliveryDaysText),
            revisions: p.revisions,
            items: p.items,
            concepts: p.concepts,
            features: p.features,
            descriptionText: p.descriptionText,
          })),
      })),
    });
  } catch (error) {
    return apiError(error);
  }
}
