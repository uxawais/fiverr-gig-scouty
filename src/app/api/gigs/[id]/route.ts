import { NextResponse } from 'next/server';
import { badRequest, notFound, apiError } from '@/lib/api';
import { isRecordId } from '@/lib/record-id';
import { getDb } from '@/db';
import {
  gigs,
  sellers,
  packages as packagesTable,
  faqs as faqsTable,
  tags as tagsTable,
  reviews as reviewsTable,
  snapshots,
  changes,
} from '@/db/schema';
import { eq, desc } from 'drizzle-orm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/gigs/:id — full relations, reviews, faqs, tags, snapshots, changes. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!isRecordId(id)) return badRequest('Invalid gig ID.');

  try {
    const db = getDb();
    const gigRows = await db
      .select()
      .from(gigs)
      .leftJoin(sellers, eq(gigs.sellerId, sellers.id))
      .where(eq(gigs.id, id))
      .limit(1);

    const row = gigRows[0];
    if (!row) return notFound('Gig not found.');

    const [pkgs, faqRows, tagRows, reviewRows, snapRows, changeRows] = await Promise.all([
      db.select().from(packagesTable).where(eq(packagesTable.gigId, id)),
      db
        .select()
        .from(faqsTable)
        .where(eq(faqsTable.gigId, id))
        .orderBy(faqsTable.orderIdx),
      db.select().from(tagsTable).where(eq(tagsTable.gigId, id)),
      db.select().from(reviewsTable).where(eq(reviewsTable.gigId, id)),
      db.select().from(snapshots).where(eq(snapshots.gigId, id)).orderBy(desc(snapshots.takenAt)),
      db.select().from(changes).where(eq(changes.gigId, id)).orderBy(desc(changes.detectedAt)),
    ]);

    const toNumber = (v: string | null): number | null => (v === null ? null : Number(v));

    return NextResponse.json({
      gig: {
        ...row.gigs,
        rating: toNumber(row.gigs.rating),
      },
      seller: row.sellers,
      packages: pkgs.map((p) => ({
        ...p,
        price: toNumber(p.price),
        priceWithFees: toNumber(p.priceWithFees),
      })),
      faqs: faqRows,
      // Empty array = Fiverr displayed no tags for this gig.
      tags: tagRows.map((t) => t.tag),
      reviews: reviewRows.map((r) => ({ ...r, stars: toNumber(r.stars) })),
      snapshots: snapRows,
      changes: changeRows,
    });
  } catch (error) {
    return apiError(error);
  }
}
