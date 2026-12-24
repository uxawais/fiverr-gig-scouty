import { NextResponse } from 'next/server';
import { requireSession, unauthorized, apiError, badRequest } from '@/lib/api';
import { getDb } from '@/db';
import { gigs, sellers } from '@/db/schema';
import { inArray } from 'drizzle-orm';
import { listGigsForLibrary } from '@/lib/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/gigs — library listing: minimal fields + tags + price range +
 * snapshot count / latest snapshot age.
 */
export async function GET() {
  if (!(await requireSession())) return unauthorized();

  try {
    return NextResponse.json({ gigs: await listGigsForLibrary() });
  } catch (error) {
    return apiError(error);
  }
}

/**
 * DELETE /api/gigs — the Settings "Clear cache" action.
 *
 * Deleting a gig cascades to packages / faqs / tags / reviews / snapshots /
 * changes, so every URL is fetched fresh on its next analyze.
 * ?includeSellers=1 also removes seller profiles.
 * Users, settings and the fetch log are always preserved.
 */
export async function DELETE(request: Request) {
  if (!(await requireSession())) return unauthorized();

  try {
    const db = getDb();
    const url = new URL(request.url);
    const includeSellers = url.searchParams.get('includeSellers') === '1';
    const onlyIds = (url.searchParams.get('ids') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (url.searchParams.has('ids') && !onlyIds.length) {
      return badRequest('Select at least one gig to delete.');
    }

    const removed =
      onlyIds.length > 0
        ? await db.delete(gigs).where(inArray(gigs.id, onlyIds)).returning({ id: gigs.id })
        : await db.delete(gigs).returning({ id: gigs.id });

    let sellersRemoved = 0;
    if (includeSellers && onlyIds.length === 0) {
      // Sellers whose gigs are gone are no longer reachable from the UI.
      const rows = await db.delete(sellers).returning({ id: sellers.id });
      sellersRemoved = rows.length;
    }

    return NextResponse.json({
      gigsRemoved: removed.length,
      sellersRemoved,
    });
  } catch (error) {
    return apiError(error);
  }
}
