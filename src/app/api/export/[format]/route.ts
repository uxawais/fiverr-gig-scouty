import { NextResponse } from 'next/server';
import { isRecordId } from '@/lib/record-id';
import { badRequest, apiError } from '@/lib/api';
import { getDb } from '@/db';
import { deliveryLabel } from '@/lib/delivery';
import {
  gigs,
  sellers,
  packages as packagesTable,
  faqs as faqsTable,
  tags as tagsTable,
  reviews as reviewsTable,
} from '@/db/schema';
import { eq, inArray } from 'drizzle-orm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/export/:format  (csv | json)
 *   ?ids=a,b  optional — export only the selected gigs.
 *
 * CSV layout: one row per package, with the parent gig's metadata repeated on
 * each row so the file is pivot-table friendly.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ format: string }> }
) {
  const { format } = await params;
  if (format !== 'csv' && format !== 'json') {
    return badRequest('Format must be "csv" or "json".');
  }

  const ids = (new URL(request.url).searchParams.get('ids') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!ids.every(isRecordId)) return badRequest('Invalid gig ID.');

  try {
    const db = getDb();
    const base = db
      .select({
        id: gigs.id,
        username: gigs.username,
        slug: gigs.slug,
        title: gigs.title,
        rating: gigs.rating,
        reviewsCount: gigs.reviewsCount,
        description: gigs.description,
        categoryPath: gigs.categoryPath,
        labelTypes: gigs.labelTypes,
        starBreakdown: gigs.starBreakdown,
        subScores: gigs.subScores,
        media: gigs.media,
        moreFromSeller: gigs.moreFromSeller,
        firstSeenAt: gigs.firstSeenAt,
        updatedAt: gigs.updatedAt,
        sellerName: sellers.displayName,
        sellerLevel: sellers.level,
        sellerCountry: sellers.country,
        sellerRating: sellers.rating,
        sellerReviewsCount: sellers.reviewsCount,
      })
      .from(gigs)
      .leftJoin(sellers, eq(gigs.sellerId, sellers.id));

    const gigRows = ids.length > 0 ? await base.where(inArray(gigs.id, ids)) : await base;

    const gigIds = gigRows.map((g) => g.id);
    if (gigIds.length === 0) {
      return new NextResponse(
        format === 'csv' ? 'No gigs to export.' : JSON.stringify({ gigs: [] }, null, 2),
        { status: 200, headers: textHeaders(format, 'fiverr-gig-scout-export') }
      );
    }

    const [pkgRows, tagRows, reviewRows, faqRows] = await Promise.all([
      db.select().from(packagesTable).where(inArray(packagesTable.gigId, gigIds)),
      db.select().from(tagsTable).where(inArray(tagsTable.gigId, gigIds)),
      db.select().from(reviewsTable).where(inArray(reviewsTable.gigId, gigIds)),
      db.select().from(faqsTable).where(inArray(faqsTable.gigId, gigIds)),
    ]);

    if (format === 'json') {
      return new NextResponse(
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            gigs: gigRows.map((g) => ({
              ...g,
              rating: g.rating === null ? null : Number(g.rating),
              sellerRating: g.sellerRating === null ? null : Number(g.sellerRating),
              url: `https://www.fiverr.com/${g.username}/${g.slug}`,
              tags: tagRows.filter((t) => t.gigId === g.id).map((t) => t.tag),
              packages: pkgRows
                .filter((p) => p.gigId === g.id)
                .map((p) => ({
                  tier: p.tier,
                  badgeName: p.badgeName,
                  price: p.price === null ? null : Number(p.price),
                  priceWithFees: p.priceWithFees === null ? null : Number(p.priceWithFees),
                  deliveryDaysText: deliveryLabel(p.deliveryDaysText),
                  revisions: p.revisions,
                  items: p.items,
                  concepts: p.concepts,
                  features: p.features,
                  descriptionText: p.descriptionText,
                })),
              faqs: faqRows
                .filter((f) => f.gigId === g.id)
                .map((f) => ({ question: f.question, answer: f.answer })),
              reviews: reviewRows
                .filter((r) => r.gigId === g.id)
                .map((r) => ({ ...r, stars: r.stars === null ? null : Number(r.stars) })),
            })),
          },
          null,
          2
        ),
        { status: 200, headers: textHeaders('json', 'fiverr-gig-scout-export') }
      );
    }

    // ── CSV ────────────────────────────────────────────────────────────────
    const header = [
      'gig_url',
      'username',
      'slug',
      'gig_title',
      'gig_rating',
      'gig_reviews_count',
      'seller_name',
      'seller_level',
      'seller_country',
      'seller_rating',
      'seller_reviews_count',
      'category',
      'tags',
      'package_tier',
      'package_badge',
      'package_price',
      'package_price_with_fees',
      'delivery_days',
      'revisions',
      'items',
      'concepts',
      'package_description',
      'first_seen_at',
      'updated_at',
    ];

    const lines: string[] = [header.map(csvCell).join(',')];

    for (const g of gigRows) {
      const gigPackages = pkgRows.filter((p) => p.gigId === g.id);
      const gigTags = tagRows.filter((t) => t.gigId === g.id).map((t) => t.tag);

      const common = [
        `https://www.fiverr.com/${g.username}/${g.slug}`,
        g.username,
        g.slug,
        g.title,
        g.rating,
        g.reviewsCount,
        g.sellerName,
        g.sellerLevel,
        g.sellerCountry,
        g.sellerRating,
        g.sellerReviewsCount,
        (g.categoryPath ?? []).join(' > '),
        gigTags.join(' | '),
      ];

      if (gigPackages.length === 0) {
        // Still emit one row so the gig is not silently dropped from the export.
        lines.push([...common, '', '', '', '', '', '', '', '', '', g.firstSeenAt, g.updatedAt]
          .map(csvCell)
          .join(','));
        continue;
      }

      for (const p of gigPackages) {
        lines.push(
          [
            ...common,
            p.tier,
            p.badgeName,
            p.price,
            p.priceWithFees,
            deliveryLabel(p.deliveryDaysText),
            p.revisions,
            p.items,
            p.concepts,
            p.descriptionText,
            g.firstSeenAt,
            g.updatedAt,
          ]
            .map(csvCell)
            .join(',')
        );
      }
    }

    return new NextResponse(lines.join('\r\n'), {
      status: 200,
      headers: textHeaders('csv', 'fiverr-gig-scout-export'),
    });
  } catch (error) {
    return apiError(error);
  }
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = value instanceof Date ? value.toISOString() : String(value);
  // Neutralise CSV formula injection in spreadsheet apps.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function textHeaders(format: string, filename: string): Record<string, string> {
  const mime = format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8';
  const ext = format === 'csv' ? 'csv' : 'json';
  return {
    'Content-Type': mime,
    'Content-Disposition': `attachment; filename="${filename}.${ext}"`,
    'Cache-Control': 'no-store',
  };
}
