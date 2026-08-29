/**
 * Persistence layer: writes parsed Fiverr data into Postgres, creates a
 * snapshot on every successful fetch, and diffs that snapshot against the
 * previous one to produce `changes` rows.
 */

import { db } from '@/db';
import {
  sellers,
  gigs,
  packages as packagesTable,
  faqs as faqsTable,
  tags as tagsTable,
  reviews as reviewsTable,
  snapshots,
  changes,
  fetchLog,
} from '@/db/schema';
import { eq, and, desc, sql } from 'drizzle-orm';
import type { ParsedGig } from './parser/gig-parser';
import type { ParsedSellerProfile } from './parser/seller-parser';
import { hashString } from './parser/utils';

export type FetchSource = 'proxy' | 'paste' | 'cache';

// ── Helpers ────────────────────────────────────────────────────────────────

function num(value: number | null | undefined): string | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : String(value);
}

export async function logFetch(entry: {
  targetType: string;
  target: string;
  source: FetchSource;
  status: string;
  error?: string | null;
  durationMs: number;
}): Promise<void> {
  try {
    await db.insert(fetchLog).values({
      targetType: entry.targetType,
      target: entry.target.slice(0, 500),
      source: entry.source,
      status: entry.status,
      error: entry.error ? entry.error.slice(0, 1000) : null,
      durationMs: Math.round(entry.durationMs),
    });
  } catch {
    // Logging must never break a request.
  }
}

// ── Sellers ────────────────────────────────────────────────────────────────

export async function upsertSeller(profile: ParsedSellerProfile): Promise<string | null> {
  if (!profile.username) return null;

  const values = {
    username: profile.username,
    displayName: profile.displayName,
    title: profile.title,
    level: profile.level,
    rating: num(profile.rating),
    reviewsCount: profile.reviewsCount ?? 0,
    country: profile.country,
    memberSince: profile.memberSince,
    avgResponse: profile.avgResponse,
    lastDelivery: profile.lastDelivery,
    languages: profile.languages ?? [],
    bio: profile.bio,
    hourlyRate: profile.hourlyRate,
    clients: profile.clients ?? [],
    updatedAt: new Date(),
  };

  // Only overwrite fields we actually parsed — a partial view of the seller
  // must not blank out data we already hold.
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  for (const [key, value] of Object.entries(values)) {
    if (key === 'updatedAt') continue;
    if (value !== null && value !== undefined) patch[key] = value;
  }

  const inserted = await db
    .insert(sellers)
    .values({ username: profile.username, ...patch } as typeof sellers.$inferInsert)
    .onConflictDoUpdate({ target: sellers.username, set: patch })
    .returning({ id: sellers.id });

  return inserted[0]?.id ?? null;
}

// ── Gigs ───────────────────────────────────────────────────────────────────

export interface SaveGigResult {
  gigId: string;
  snapshotId: string;
  isFirstSnapshot: boolean;
  changeCount: number;
}

export async function saveGig(parsed: ParsedGig): Promise<SaveGigResult> {
  const { username, slug } = parsed;
  if (!username || !slug) {
    throw new Error('Parsed gig is missing username or slug.');
  }

  // Attach the seller when we know who it is.
  const sellerRows = await db
    .select({ id: sellers.id })
    .from(sellers)
    .where(eq(sellers.username, username));
  const sellerId = sellerRows[0]?.id ?? null;

  const tagsValue = parsed.tags === 'not displayed' ? null : parsed.tags;
  const descriptionHash = parsed.description ? hashString(parsed.description) : null;

  const gigValues = {
    sellerId,
    username,
    slug,
    title: parsed.title || null,
    categoryPath: parsed.categoryPath ?? [],
    labelTypes: parsed.labelTypes ?? [],
    description: parsed.description,
    rating: num(parsed.rating),
    reviewsCount: parsed.reviewsCount ?? 0,
    starBreakdown: parsed.starBreakdown ?? {},
    subScores: parsed.subScores ?? null,
    media: parsed.media ?? { images: 0, hasVideo: false, pdfSamples: [] },
    moreFromSeller: parsed.moreFromSeller ?? [],
    updatedAt: new Date(),
  };

  const inserted = await db
    .insert(gigs)
    .values(gigValues)
    .onConflictDoUpdate({
      target: [gigs.username, gigs.slug],
      set: { ...gigValues, firstSeenAt: sql`${gigs.firstSeenAt}` },
    })
    .returning({ id: gigs.id });

  const gigId = inserted[0].id;

  // Replace the child collections — the parsed page is always the full picture
  // of what Fiverr displayed for this gig.
  await db.delete(packagesTable).where(eq(packagesTable.gigId, gigId));
  await db.delete(faqsTable).where(eq(faqsTable.gigId, gigId));
  await db.delete(tagsTable).where(eq(tagsTable.gigId, gigId));
  await db.delete(reviewsTable).where(eq(reviewsTable.gigId, gigId));

  if (parsed.packages.length > 0) {
    await db.insert(packagesTable).values(
      parsed.packages.map((p) => ({
        gigId,
        tier: p.tier,
        badgeName: p.badgeName,
        price: num(p.price),
        priceWithFees: num(p.priceWithFees),
        deliveryDaysText: p.deliveryDaysText,
        revisions: p.revisions,
        items: p.items,
        concepts: p.concepts,
        features: p.features ?? {},
        descriptionText: p.descriptionText,
      }))
    );
  }

  if (parsed.faqs.length > 0) {
    await db.insert(faqsTable).values(
      parsed.faqs.map((f, i) => ({
        gigId,
        question: f.question,
        answer: f.answer,
        orderIdx: i,
      }))
    );
  }

  if (tagsValue && tagsValue.length > 0) {
    await db.insert(tagsTable).values(tagsValue.map((tag) => ({ gigId, tag })));
  }

  if (parsed.reviews.length > 0) {
    await db.insert(reviewsTable).values(
      parsed.reviews.map((r) => ({
        gigId,
        buyer: r.buyer,
        country: r.country,
        stars: num(r.stars),
        ageText: r.ageText,
        text: r.text,
        pricePaid: r.pricePaid,
        durationText: r.durationText,
        sellerResponse: r.sellerResponse,
        hasFiles: r.hasFiles,
        files: r.files ?? [],
        fetchedAt: new Date(),
      }))
    );
  }

  // ── Snapshot + change detection ──────────────────────────────────────────
  const packagesJson = parsed.packages.map((p) => ({
    tier: p.tier,
    price: p.price,
    deliveryDaysText: p.deliveryDaysText,
    revisions: p.revisions,
  }));

  const previous = await db
    .select()
    .from(snapshots)
    .where(eq(snapshots.gigId, gigId))
    .orderBy(desc(snapshots.takenAt))
    .limit(1);

  const snapshotRows = await db
    .insert(snapshots)
    .values({
      gigId,
      takenAt: new Date(),
      rating: num(parsed.rating),
      reviewsCount: parsed.reviewsCount ?? 0,
      packagesJson,
      tagsJson: tagsValue,
      descriptionHash,
    })
    .returning({ id: snapshots.id });

  const snapshotId = snapshotRows[0].id;
  const prev = previous[0];
  const isFirstSnapshot = !prev;

  const changeCount = prev
    ? await recordChanges(gigId, snapshotId, prev, {
        rating: num(parsed.rating),
        reviewsCount: parsed.reviewsCount ?? 0,
        packagesJson,
        tagsJson: tagsValue,
        descriptionHash,
      })
    : 0;

  return { gigId, snapshotId, isFirstSnapshot, changeCount };
}

type SnapshotShape = {
  rating: string | null;
  reviewsCount: number | null;
  packagesJson: Array<{
    tier: string;
    price: number | null;
    deliveryDaysText: string | null;
    revisions: string | null;
  }> | null;
  tagsJson: string[] | null;
  descriptionHash: string | null;
};

/**
 * Diff the previous snapshot against the new one and write one `changes` row
 * per detected difference. Identical snapshots write nothing.
 */
async function recordChanges(
  gigId: string,
  snapshotId: string,
  prev: SnapshotShape,
  next: SnapshotShape
): Promise<number> {
  const rows: Array<{ field: string; oldValue: string | null; newValue: string | null }> = [];

  const push = (field: string, oldValue: string | null, newValue: string | null) => {
    if (oldValue === newValue) return;
    rows.push({ field, oldValue, newValue });
  };

  push('rating', prev.rating, next.rating);
  push('reviewsCount', String(prev.reviewsCount ?? ''), String(next.reviewsCount ?? ''));
  push('description', prev.descriptionHash, next.descriptionHash);

  const prevTags = (prev.tagsJson ?? []).slice().sort().join(', ');
  const nextTags = (next.tagsJson ?? []).slice().sort().join(', ');
  push('tags', prevTags || null, nextTags || null);

  const prevPkg = prev.packagesJson ?? [];
  const nextPkg = next.packagesJson ?? [];
  for (const pkg of nextPkg) {
    const before = prevPkg.find((p) => p.tier === pkg.tier);
    if (!before) continue;
    push(`package.${pkg.tier}.price`, String(before.price ?? ''), String(pkg.price ?? ''));
    push(
      `package.${pkg.tier}.deliveryDays`,
      before.deliveryDaysText ?? null,
      pkg.deliveryDaysText ?? null
    );
    push(`package.${pkg.tier}.revisions`, before.revisions ?? null, pkg.revisions ?? null);
  }

  if (rows.length === 0) return 0;

  await db
    .insert(changes)
    .values(rows.map((r) => ({ gigId, snapshotId, ...r, detectedAt: new Date() })));

  return rows.length;
}

// ── Cache lookup ───────────────────────────────────────────────────────────

/**
 * A gig is "fresh" when it exists AND its most recent snapshot is newer than
 * the configured TTL. Fresh gigs are served from the database with zero
 * network calls.
 */
export async function findFreshGig(
  username: string,
  slug: string,
  cacheTtlHours: number
): Promise<{ id: string; snapshotAgeHours: number } | null> {
  const rows = await db
    .select({ id: gigs.id, updatedAt: gigs.updatedAt })
    .from(gigs)
    .where(and(eq(gigs.username, username), eq(gigs.slug, slug)))
    .limit(1);

  const gig = rows[0];
  if (!gig) return null;

  const ageMs = Date.now() - new Date(gig.updatedAt).getTime();
  const ageHours = ageMs / (1000 * 60 * 60);

  if (ageHours > cacheTtlHours) return null;

  return { id: gig.id, snapshotAgeHours: ageHours };
}

export async function findGig(username: string, slug: string): Promise<string | null> {
  const rows = await db
    .select({ id: gigs.id })
    .from(gigs)
    .where(and(eq(gigs.username, username), eq(gigs.slug, slug)))
    .limit(1);
  return rows[0]?.id ?? null;
}
