/**
 * Read queries used by server components for first paint.
 * Client components re-fetch the same shapes through the /api routes.
 */

import { getDb } from '@/db';
import { deliveryLabel } from './delivery';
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
import { desc, eq, inArray, sql } from 'drizzle-orm';
import type {
  GigListItem,
  SellerListItem,
  GigDetail,
  SellerDetail,
  ReviewView,
  PackageView,
} from './types';

const HOUR_MS = 3_600_000;

function toNum(value: string | null): number | null {
  if (value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function ageHours(date: Date | string | null): number | null {
  if (!date) return null;
  return Number(((Date.now() - new Date(date).getTime()) / HOUR_MS).toFixed(2));
}

export function gigUrl(username: string, slug: string): string {
  return `https://www.fiverr.com/${username}/${slug}`;
}

// ── Library listing ────────────────────────────────────────────────────────

/**
 * Gigs plus the derived fields the library filters need: tags, price range and
 * snapshot count. Tags and prices are aggregated in JS — the library is a
 * personal research tool, so the row count stays small and this avoids three
 * correlated subqueries per request.
 */
export async function listGigsForLibrary(): Promise<GigListItem[]> {
  const db = getDb();
  const latest = db
    .select({
      gigId: snapshots.gigId,
      takenAt: sql<Date>`max(${snapshots.takenAt})`.as('taken_at'),
      count: sql<number>`count(*)::int`.as('snapshot_count'),
    })
    .from(snapshots)
    .groupBy(snapshots.gigId)
    .as('latest');

  const rows = await db
    .select({
      id: gigs.id,
      username: gigs.username,
      slug: gigs.slug,
      title: gigs.title,
      rating: gigs.rating,
      reviewsCount: gigs.reviewsCount,
      updatedAt: gigs.updatedAt,
      firstSeenAt: gigs.firstSeenAt,
      sellerId: gigs.sellerId,
      sellerName: sellers.displayName,
      sellerCountry: sellers.country,
      sellerLevel: sellers.level,
      snapshotTakenAt: latest.takenAt,
      snapshotCount: latest.count,
    })
    .from(gigs)
    .leftJoin(sellers, eq(gigs.sellerId, sellers.id))
    .leftJoin(latest, eq(latest.gigId, gigs.id))
    .orderBy(desc(gigs.updatedAt));

  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);

  const [tagRows, pkgRows] = await Promise.all([
    db
      .select({ gigId: tagsTable.gigId, tag: tagsTable.tag })
      .from(tagsTable)
      .where(inArray(tagsTable.gigId, ids)),
    db
      .select({ gigId: packagesTable.gigId, price: packagesTable.price })
      .from(packagesTable)
      .where(inArray(packagesTable.gigId, ids)),
  ]);

  const tagsByGig = new Map<string, string[]>();
  for (const { gigId, tag } of tagRows) {
    const gigTags = tagsByGig.get(gigId) ?? [];
    gigTags.push(tag);
    tagsByGig.set(gigId, gigTags);
  }

  const pricesByGig = new Map<string, number[]>();
  for (const { gigId, price } of pkgRows) {
    const parsed = toNum(price);
    if (parsed === null) continue;
    const gigPrices = pricesByGig.get(gigId) ?? [];
    gigPrices.push(parsed);
    pricesByGig.set(gigId, gigPrices);
  }

  return rows.map((r) => {
    const prices = pricesByGig.get(r.id) ?? [];

    return {
      id: r.id,
      username: r.username,
      slug: r.slug,
      title: r.title,
      rating: toNum(r.rating),
      reviewsCount: r.reviewsCount,
      sellerName: r.sellerName,
      sellerCountry: r.sellerCountry,
      sellerLevel: r.sellerLevel,
      sellerId: r.sellerId,
      updatedAt: new Date(r.updatedAt).toISOString(),
      firstSeenAt: new Date(r.firstSeenAt).toISOString(),
      snapshotCount: r.snapshotCount ?? 0,
      ageHours: ageHours(r.snapshotTakenAt ?? r.updatedAt),
      tags: tagsByGig.get(r.id) ?? [],
      minPrice: prices.length > 0 ? Math.min(...prices) : null,
      maxPrice: prices.length > 0 ? Math.max(...prices) : null,
      url: gigUrl(r.username, r.slug),
    };
  });
}

export async function listSellersForLibrary(): Promise<SellerListItem[]> {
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
      level: sellers.level,
      rating: sellers.rating,
      reviewsCount: sellers.reviewsCount,
      country: sellers.country,
      memberSince: sellers.memberSince,
      gigCount: counts.gigCount,
    })
    .from(sellers)
    .leftJoin(counts, eq(counts.sellerId, sellers.id))
    .orderBy(desc(sellers.updatedAt));

  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    displayName: r.displayName,
    level: r.level,
    rating: toNum(r.rating),
    reviewsCount: r.reviewsCount,
    country: r.country,
    memberSince: r.memberSince,
    gigCount: r.gigCount ?? 0,
  }));
}

// ── Detail views ───────────────────────────────────────────────────────────

export async function getGigDetail(id: string): Promise<GigDetail | null> {
  const db = getDb();
  const rows = await db
    .select({
      id: gigs.id,
      gigId: gigs.gigId,
      username: gigs.username,
      slug: gigs.slug,
      title: gigs.title,
      description: gigs.description,
      categoryPath: gigs.categoryPath,
      labelTypes: gigs.labelTypes,
      rating: gigs.rating,
      reviewsCount: gigs.reviewsCount,
      starBreakdown: gigs.starBreakdown,
      subScores: gigs.subScores,
      media: gigs.media,
      moreFromSeller: gigs.moreFromSeller,
      updatedAt: gigs.updatedAt,
      firstSeenAt: gigs.firstSeenAt,
      sellerId: gigs.sellerId,
      sellerName: sellers.displayName,
      sellerCountry: sellers.country,
      sellerLevel: sellers.level,
    })
    .from(gigs)
    .leftJoin(sellers, eq(gigs.sellerId, sellers.id))
    .where(eq(gigs.id, id))
    .limit(1);

  const gig = rows[0];
  if (!gig) return null;

  const [pkgs, faqRows, tagRows, reviewRows, snapshotRows, changeRows] = await Promise.all([
    db.select().from(packagesTable).where(eq(packagesTable.gigId, id)),
    db.select().from(faqsTable).where(eq(faqsTable.gigId, id)).orderBy(faqsTable.orderIdx),
    db.select().from(tagsTable).where(eq(tagsTable.gigId, id)),
    db.select().from(reviewsTable).where(eq(reviewsTable.gigId, id)),
    db.select().from(snapshots).where(eq(snapshots.gigId, id)).orderBy(snapshots.takenAt),
    db
      .select()
      .from(changes)
      .where(eq(changes.gigId, id))
      .orderBy(desc(changes.detectedAt))
      .limit(100),
  ]);

  const prices = pkgs.map((p) => toNum(p.price)).filter((p): p is number => p !== null);

  return {
    id: gig.id,
    gigId: gig.gigId,
    username: gig.username,
    slug: gig.slug,
    title: gig.title,
    description: gig.description,
    categoryPath: gig.categoryPath ?? [],
    labelTypes: (gig.labelTypes as string[] | null) ?? [],
    rating: toNum(gig.rating),
    reviewsCount: gig.reviewsCount,
    starBreakdown: gig.starBreakdown,
    subScores: gig.subScores ?? null,
    media: gig.media ?? null,
    moreFromSeller: gig.moreFromSeller ?? [],
    sellerName: gig.sellerName,
    sellerCountry: gig.sellerCountry,
    sellerLevel: gig.sellerLevel,
    sellerId: gig.sellerId,
    updatedAt: new Date(gig.updatedAt).toISOString(),
    firstSeenAt: new Date(gig.firstSeenAt).toISOString(),
    snapshotCount: snapshotRows.length,
    ageHours: ageHours(snapshotRows[snapshotRows.length - 1]?.takenAt ?? gig.updatedAt),
    tags: tagRows.map((t) => t.tag),
    minPrice: prices.length > 0 ? Math.min(...prices) : null,
    maxPrice: prices.length > 0 ? Math.max(...prices) : null,
    url: gigUrl(gig.username, gig.slug),
    packages: pkgs.map(toPackageView),
    faqs: faqRows.map((f) => ({ id: f.id, question: f.question, answer: f.answer })),
    reviews: reviewRows.map(toReviewView),
    snapshots: snapshotRows.map((s) => ({
      id: s.id,
      takenAt: new Date(s.takenAt).toISOString(),
      rating: toNum(s.rating),
      reviewsCount: s.reviewsCount,
    })),
    changes: changeRows.map((c) => ({
      id: c.id,
      field: c.field,
      oldValue: c.oldValue,
      newValue: c.newValue,
      detectedAt: new Date(c.detectedAt).toISOString(),
    })),
  };
}

export async function getSellerDetail(id: string): Promise<SellerDetail | null> {
  const db = getDb();
  const [rows, gigRows] = await Promise.all([
    db.select().from(sellers).where(eq(sellers.id, id)).limit(1),
    db
      .select({
        id: gigs.id,
        username: gigs.username,
        slug: gigs.slug,
        title: gigs.title,
        rating: gigs.rating,
        reviewsCount: gigs.reviewsCount,
        updatedAt: gigs.updatedAt,
        firstSeenAt: gigs.firstSeenAt,
      })
      .from(gigs)
      .where(eq(gigs.sellerId, id))
      .orderBy(desc(gigs.updatedAt)),
  ]);
  const seller = rows[0];
  if (!seller) return null;

  const gigIds = gigRows.map((g) => g.id);

  const [reviewRows, pkgRows] = await Promise.all([
    gigIds.length > 0
      ? db.select().from(reviewsTable).where(inArray(reviewsTable.gigId, gigIds))
      : Promise.resolve([]),
    gigIds.length > 0
      ? db
          .select({ gigId: packagesTable.gigId, price: packagesTable.price })
          .from(packagesTable)
          .where(inArray(packagesTable.gigId, gigIds))
      : Promise.resolve([]),
  ]);

  const pricesByGig = new Map<string, number[]>();
  for (const { gigId, price } of pkgRows) {
    const parsed = toNum(price);
    if (parsed === null) continue;
    const gigPrices = pricesByGig.get(gigId) ?? [];
    gigPrices.push(parsed);
    pricesByGig.set(gigId, gigPrices);
  }

  const gigTitleById = new Map(gigRows.map((g) => [g.id, g.title]));
  const gigSlugById = new Map(gigRows.map((g) => [g.id, g.slug]));

  return {
    id: seller.id,
    username: seller.username,
    displayName: seller.displayName,
    title: seller.title,
    level: seller.level,
    rating: toNum(seller.rating),
    reviewsCount: seller.reviewsCount,
    country: seller.country,
    memberSince: seller.memberSince,
    avgResponse: seller.avgResponse,
    lastDelivery: seller.lastDelivery,
    languages: seller.languages ?? [],
    bio: seller.bio,
    hourlyRate: seller.hourlyRate,
    clients: (seller.clients as string[] | null) ?? [],
    gigs: gigRows.map((g) => {
      const prices = pricesByGig.get(g.id) ?? [];
      return {
        id: g.id,
        username: g.username,
        slug: g.slug,
        title: g.title,
        rating: toNum(g.rating),
        reviewsCount: g.reviewsCount,
        sellerName: seller.displayName,
        sellerCountry: seller.country,
        sellerLevel: seller.level,
        sellerId: seller.id,
        updatedAt: new Date(g.updatedAt).toISOString(),
        firstSeenAt: new Date(g.firstSeenAt).toISOString(),
        snapshotCount: 0,
        ageHours: ageHours(g.updatedAt),
        tags: [],
        minPrice: prices.length > 0 ? Math.min(...prices) : null,
        maxPrice: prices.length > 0 ? Math.max(...prices) : null,
        url: gigUrl(g.username, g.slug),
      };
    }),
    reviews: reviewRows.map((r) => ({
      ...toReviewView(r),
      gigTitle: gigTitleById.get(r.gigId) ?? null,
      gigSlug: gigSlugById.get(r.gigId) ?? null,
    })),
  };
}

export function toPackageView(p: typeof packagesTable.$inferSelect): PackageView {
  return {
    id: p.id,
    tier: p.tier,
    badgeName: p.badgeName,
    price: toNum(p.price),
    priceWithFees: toNum(p.priceWithFees),
    deliveryDaysText: deliveryLabel(p.deliveryDaysText),
    revisions: p.revisions,
    items: p.items,
    concepts: p.concepts,
    features: p.features,
    descriptionText: p.descriptionText,
  };
}

export function toReviewView(r: typeof reviewsTable.$inferSelect): ReviewView {
  return {
    id: r.id,
    buyer: r.buyer,
    country: r.country,
    stars: toNum(r.stars),
    ageText: r.ageText,
    text: r.text,
    pricePaid: r.pricePaid,
    durationText: r.durationText,
    sellerResponse: r.sellerResponse,
    hasFiles: r.hasFiles ?? false,
    files: r.files ?? [],
  };
}
