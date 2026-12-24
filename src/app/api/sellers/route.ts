import { NextResponse } from 'next/server';
import { requireSession, unauthorized, apiError } from '@/lib/api';
import { getDb } from '@/db';
import { sellers, gigs } from '@/db/schema';
import { desc, eq, sql } from 'drizzle-orm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/sellers — every saved seller with its gig count. */
export async function GET() {
  if (!(await requireSession())) return unauthorized();

  try {
    const db = getDb();
    const counts = db
      .select({
        sellerId: gigs.sellerId,
        gigCount: sql<number>`count(*)::int`.as('gig_count'),
      })
      .from(gigs)
      .groupBy(gigs.sellerId)
      .as('counts');

    const rows = await db
      .select({
        id: sellers.id,
        username: sellers.username,
        displayName: sellers.displayName,
        title: sellers.title,
        level: sellers.level,
        rating: sellers.rating,
        reviewsCount: sellers.reviewsCount,
        country: sellers.country,
        memberSince: sellers.memberSince,
        avgResponse: sellers.avgResponse,
        lastDelivery: sellers.lastDelivery,
        languages: sellers.languages,
        bio: sellers.bio,
        hourlyRate: sellers.hourlyRate,
        clients: sellers.clients,
        updatedAt: sellers.updatedAt,
        gigCount: counts.gigCount,
      })
      .from(sellers)
      .leftJoin(counts, eq(counts.sellerId, sellers.id))
      .orderBy(desc(sellers.updatedAt));

    return NextResponse.json({
      sellers: rows.map((r) => ({
        ...r,
        rating: r.rating === null ? null : Number(r.rating),
        gigCount: r.gigCount ?? 0,
      })),
    });
  } catch (error) {
    return apiError(error);
  }
}
