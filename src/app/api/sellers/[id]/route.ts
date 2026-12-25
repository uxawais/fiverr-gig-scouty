import { NextResponse } from 'next/server';
import { badRequest, notFound, apiError } from '@/lib/api';
import { isRecordId } from '@/lib/record-id';
import { getDb } from '@/db';
import { sellers, gigs, reviews as reviewsTable } from '@/db/schema';
import { eq, desc, inArray } from 'drizzle-orm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/sellers/:id — seller profile, its saved gigs, and every review
 * collected across those gigs (each tagged with the gig it belongs to, so the
 * UI can group positive vs negative feedback per gig).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isRecordId(id)) return badRequest('Invalid seller ID.');

  try {
    const db = getDb();
    const sellerRows = await db.select().from(sellers).where(eq(sellers.id, id)).limit(1);
    const seller = sellerRows[0];
    if (!seller) return notFound('Seller not found.');

    const gigRows = await db
      .select()
      .from(gigs)
      .where(eq(gigs.sellerId, id))
      .orderBy(desc(gigs.updatedAt));

    const gigIds = gigRows.map((g) => g.id);

    const reviewRows =
      gigIds.length > 0
        ? await db
            .select()
            .from(reviewsTable)
            .where(inArray(reviewsTable.gigId, gigIds))
        : [];

    const gigTitleById = new Map(gigRows.map((g) => [g.id, g.title]));
    const gigSlugById = new Map(gigRows.map((g) => [g.id, g.slug]));

    return NextResponse.json({
      seller: {
        ...seller,
        rating: seller.rating === null ? null : Number(seller.rating),
      },
      gigs: gigRows.map((g) => ({
        id: g.id,
        slug: g.slug,
        title: g.title,
        rating: g.rating === null ? null : Number(g.rating),
        reviewsCount: g.reviewsCount,
        updatedAt: g.updatedAt,
      })),
      reviews: reviewRows.map((r) => ({
        ...r,
        stars: r.stars === null ? null : Number(r.stars),
        gigTitle: gigTitleById.get(r.gigId) ?? null,
        gigSlug: gigSlugById.get(r.gigId) ?? null,
      })),
    });
  } catch (error) {
    return apiError(error);
  }
}
