import { NextResponse } from 'next/server';
import { requireSession, unauthorized, badRequest, apiError } from '@/lib/api';
import { upsertSeller, saveGig, logFetch } from '@/lib/store';
import type { ParsedGig, ParsedPackage, ParsedReview } from '@/lib/parser/gig-parser';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/import — restore a library from a previously downloaded
 * `GET /api/export/json` file. This is the Settings "Import library" action.
 *
 * Zero network calls: everything here comes from the uploaded payload.
 *
 * Accepts either:
 *   { exportedAt, gigs: [ ... ] }        (the exact export shape)
 *   [ ... ]                              (a bare array of gigs)
 */

const TIERS = ['basic', 'standard', 'premium'] as const;

export async function POST(request: Request) {
  if (!(await requireSession())) return unauthorized();

  const startedAt = Date.now();

  try {
    const body = await request.json();
    const list: unknown = Array.isArray(body) ? body : body?.gigs;

    if (!Array.isArray(list)) {
      return badRequest('Expected {"gigs": [...]} or an array of gigs.');
    }
    if (list.length === 0) {
      return badRequest('That file contains no gigs.');
    }
    if (list.length > 500) {
      return badRequest('That file is too large (max 500 gigs).');
    }

    const imported: string[] = [];
    const skipped: Array<{ url: string; reason: string }> = [];

    for (const raw of list) {
      const gig = raw as Record<string, unknown>;
      const username = str(gig.username);
      const slug = str(gig.slug);

      if (!username || !slug) {
        skipped.push({ url: String(gig?.url ?? '(unknown)'), reason: 'Missing username or slug.' });
        continue;
      }

      try {
        await upsertSeller({
          username,
          displayName: str(gig.sellerName),
          title: null,
          level: str(gig.sellerLevel),
          rating: toNum(gig.sellerRating),
          reviewsCount: toInt(gig.sellerReviewsCount),
          country: str(gig.sellerCountry),
          memberSince: null,
          avgResponse: null,
          lastDelivery: null,
          languages: [],
          bio: null,
          hourlyRate: null,
          clients: [],
          gigCatalog: [],
        });

        const result = await saveGig(toParsedGig(gig));
        imported.push(result.gigId);
      } catch (error) {
        skipped.push({
          url: `https://www.fiverr.com/${username}/${slug}`,
          reason: error instanceof Error ? error.message : 'Import failed.',
        });
      }
    }

    await logFetch({
      targetType: 'import',
      target: `${imported.length} gig(s)`,
      source: 'paste',
      status: imported.length > 0 ? 'ok' : 'empty',
      durationMs: Date.now() - startedAt,
    });

    return NextResponse.json({
      imported: imported.length,
      skipped,
    });
  } catch (error) {
    return apiError(error);
  }
}

// ── Coercion helpers ───────────────────────────────────────────────────────
// Imports come from user-supplied files, so every field is validated rather
// than trusted.

function str(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toNum(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toInt(value: unknown): number | null {
  const n = toNum(value);
  return n === null ? null : Math.round(n);
}

function toTier(value: unknown): ParsedPackage['tier'] {
  const text = str(value)?.toLowerCase() ?? '';
  return (TIERS as readonly string[]).includes(text) ? (text as ParsedPackage['tier']) : 'basic';
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function toReviews(value: unknown): ParsedReview[] {
  if (!Array.isArray(value)) return [];
  return value.map((r) => {
    const row = r as Record<string, unknown>;
    return {
      buyer: str(row.buyer),
      country: str(row.country),
      stars: toNum(row.stars),
      ageText: str(row.ageText),
      text: str(row.text),
      pricePaid: str(row.pricePaid),
      durationText: str(row.durationText),
      sellerResponse: str(row.sellerResponse),
      hasFiles: row.hasFiles === true,
      files: toStringArray(row.files),
    };
  });
}

function toPackages(value: unknown): ParsedPackage[] {
  if (!Array.isArray(value)) return [];
  return value.map((p) => {
    const row = p as Record<string, unknown>;
    return {
      tier: toTier(row.tier),
      badgeName: str(row.badgeName),
      price: toNum(row.price),
      priceWithFees: toNum(row.priceWithFees),
      deliveryDaysText: str(row.deliveryDaysText),
      revisions: str(row.revisions),
      items: str(row.items),
      concepts: str(row.concepts),
      features:
        row.features && typeof row.features === 'object'
          ? (row.features as Record<string, boolean>)
          : {},
      descriptionText: str(row.descriptionText),
    };
  });
}

/** Rebuild the parser's output shape so imports reuse the normal save path. */
function toParsedGig(gig: Record<string, unknown>): ParsedGig {
  const packages = toPackages(gig.packages);
  const tags = toStringArray(gig.tags);

  return {
    username: String(gig.username),
    slug: String(gig.slug),
    title: str(gig.title) ?? String(gig.slug),
    description: str(gig.description),
    categoryPath: toStringArray(gig.categoryPath),
    labelTypes: toStringArray(gig.labelTypes),
    rating: toNum(gig.rating),
    reviewsCount: toInt(gig.reviewsCount) ?? 0,
    starBreakdown:
      gig.starBreakdown && typeof gig.starBreakdown === 'object'
        ? (gig.starBreakdown as Record<string, number>)
        : {},
    subScores:
      gig.subScores && typeof gig.subScores === 'object'
        ? (gig.subScores as ParsedGig['subScores'])
        : null,
    // Per-package fees are authoritative; the top-level number is only used as
    // a fallback when the export carries no packages.
    priceWithFees: packages.find((p) => p.priceWithFees !== null)?.priceWithFees ?? null,
    media: {
      images: toInt((gig.media as Record<string, unknown> | undefined)?.images) ?? 0,
      hasVideo: (gig.media as Record<string, unknown> | undefined)?.hasVideo === true,
      pdfSamples: toStringArray((gig.media as Record<string, unknown> | undefined)?.pdfSamples),
    },
    packages,
    faqs: Array.isArray(gig.faqs)
      ? gig.faqs.map((f) => {
          const row = f as Record<string, unknown>;
          return { question: str(row.question) ?? '', answer: str(row.answer) ?? '' };
        })
      : [],
    tags,
    reviews: toReviews(gig.reviews),
    moreFromSeller: Array.isArray(gig.moreFromSeller)
      ? gig.moreFromSeller.map((m) => {
          const row = m as Record<string, unknown>;
          return {
            slug: str(row.slug) ?? '',
            title: str(row.title) ?? '',
            rating: toNum(row.rating),
            reviewsCount: toInt(row.reviewsCount),
            fromPrice: toNum(row.fromPrice),
          };
        })
      : [],
    seller: {
      displayName: str(gig.sellerName),
      title: null,
      level: str(gig.sellerLevel),
      rating: toNum(gig.sellerRating),
      reviewsCount: toInt(gig.sellerReviewsCount),
      country: str(gig.sellerCountry),
      memberSince: null,
      avgResponse: null,
      lastDelivery: null,
      languages: [],
      bio: null,
      hourlyRate: null,
      clients: [],
    },
  };
}
