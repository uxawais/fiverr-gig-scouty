import {
  pgTable, uuid, text, integer, numeric, boolean, timestamp, jsonb, uniqueIndex, pgEnum,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// Enums
export const packageTierEnum = pgEnum('package_tier', ['basic', 'standard', 'premium']);
export const fetchSourceEnum = pgEnum('fetch_source', ['proxy', 'paste', 'cache']);

// Users
export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
});

// Sellers
export const sellers = pgTable('sellers', {
  id: uuid('id').primaryKey().defaultRandom(),
  username: text('username').notNull().unique(),
  displayName: text('display_name'),
  title: text('title'),
  level: text('level'),
  rating: numeric('rating', { precision: 3, scale: 1 }),
  reviewsCount: integer('reviews_count').default(0),
  country: text('country'),
  memberSince: text('member_since'),
  avgResponse: text('avg_response'),
  lastDelivery: text('last_delivery'),
  languages: jsonb('languages').$type<string[]>(),
  bio: text('bio'),
  hourlyRate: text('hourly_rate'),
  clients: jsonb('clients'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Gigs
export const gigs = pgTable('gigs', {
  id: uuid('id').primaryKey().defaultRandom(),
  sellerId: uuid('seller_id').references(() => sellers.id),
  username: text('username').notNull(),
  slug: text('slug').notNull(),
  gigId: text('gig_id'),
  title: text('title'),
  categoryPath: jsonb('category_path').$type<string[]>(),
  labelTypes: jsonb('label_types'),
  description: text('description'),
  aiSummary: text('ai_summary'),
  rating: numeric('rating', { precision: 3, scale: 1 }),
  reviewsCount: integer('reviews_count').default(0),
  starBreakdown: jsonb('star_breakdown').$type<Record<string, number>>(),
  subScores: jsonb('sub_scores').$type<{ communication?: number; quality?: number; value?: number } | null>(),
  media: jsonb('media').$type<{ images: number; hasVideo: boolean; pdfSamples: string[] }>(),
  // rating / reviewsCount / fromPrice are nullable: a "more from this seller"
  // card can render without a rating (PROMPT.md §6 — missing data is data).
  moreFromSeller: jsonb('more_from_seller').$type<
    Array<{
      slug: string;
      title: string;
      rating: number | null;
      reviewsCount: number | null;
      fromPrice: number | null;
    }>
  >(),
  firstSeenAt: timestamp('first_seen_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => [uniqueIndex('gigs_username_slug_idx').on(table.username, table.slug)]);

// Packages
export const packages = pgTable('packages', {
  id: uuid('id').primaryKey().defaultRandom(),
  gigId: uuid('gig_id').notNull().references(() => gigs.id, { onDelete: 'cascade' }),
  tier: packageTierEnum('tier').notNull(),
  badgeName: text('badge_name'),
  price: numeric('price', { precision: 10, scale: 2 }),
  priceWithFees: numeric('price_with_fees', { precision: 10, scale: 2 }),
  deliveryDaysText: text('delivery_days_text'),
  revisions: text('revisions'),
  items: text('items'),
  concepts: text('concepts'),
  features: jsonb('features').$type<Record<string, boolean>>(),
  descriptionText: text('description_text'),
});

// FAQs
export const faqs = pgTable('faqs', {
  id: uuid('id').primaryKey().defaultRandom(),
  gigId: uuid('gig_id').notNull().references(() => gigs.id, { onDelete: 'cascade' }),
  question: text('question').notNull(),
  answer: text('answer').notNull(),
  orderIdx: integer('order_idx').notNull(),
});

// Tags
export const tags = pgTable('tags', {
  id: uuid('id').primaryKey().defaultRandom(),
  gigId: uuid('gig_id').notNull().references(() => gigs.id, { onDelete: 'cascade' }),
  tag: text('tag').notNull(),
});

// Reviews
export const reviews = pgTable('reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  gigId: uuid('gig_id').notNull().references(() => gigs.id, { onDelete: 'cascade' }),
  buyer: text('buyer'),
  country: text('country'),
  // NOTE: PROMPT.md §4 specifies `stars int`, but Fiverr reports fractional
  // per-order ratings (PROMPT.md §9 asserts a 3.3-star review). Using numeric
  // preserves the real value instead of truncating 3.3 → 3.
  stars: numeric('stars', { precision: 3, scale: 1 }),
  ageText: text('age_text'),
  text: text('text'),
  pricePaid: text('price_paid'),
  durationText: text('duration_text'),
  sellerResponse: text('seller_response'),
  hasFiles: boolean('has_files').default(false),
  files: jsonb('files').$type<string[]>(),
  fetchedAt: timestamp('fetched_at').defaultNow().notNull(),
});

// Snapshots
export const snapshots = pgTable('snapshots', {
  id: uuid('id').primaryKey().defaultRandom(),
  gigId: uuid('gig_id').notNull().references(() => gigs.id, { onDelete: 'cascade' }),
  takenAt: timestamp('taken_at').defaultNow().notNull(),
  rating: numeric('rating', { precision: 3, scale: 1 }),
  reviewsCount: integer('reviews_count'),
  packagesJson: jsonb('packages_json').$type<
    Array<{ tier: string; price: number | null; deliveryDaysText: string | null; revisions: string | null }>
  >(),
  // null means "tags not displayed" on the page (PROMPT.md §6).
  tagsJson: jsonb('tags_json').$type<string[] | null>(),
  descriptionHash: text('description_hash'),
});

// Changes
export const changes = pgTable('changes', {
  id: uuid('id').primaryKey().defaultRandom(),
  gigId: uuid('gig_id').notNull().references(() => gigs.id, { onDelete: 'cascade' }),
  snapshotId: uuid('snapshot_id').notNull().references(() => snapshots.id, { onDelete: 'cascade' }),
  field: text('field').notNull(),
  oldValue: text('old_value'),
  newValue: text('new_value'),
  detectedAt: timestamp('detected_at').defaultNow().notNull(),
});

// Fetch Log
export const fetchLog = pgTable('fetch_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  targetType: text('target_type'),
  target: text('target'),
  source: fetchSourceEnum('source'),
  status: text('status'),
  error: text('error'),
  durationMs: integer('duration_ms'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Settings
export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: text('value'),
});

// Relations
export const sellersRelations = relations(sellers, ({ many }) => ({
  gigs: many(gigs),
}));

export const gigsRelations = relations(gigs, ({ one, many }) => ({
  seller: one(sellers, { fields: [gigs.sellerId], references: [sellers.id] }),
  packages: many(packages),
  faqs: many(faqs),
  tags: many(tags),
  reviews: many(reviews),
  snapshots: many(snapshots),
  changes: many(changes),
}));

export const packagesRelations = relations(packages, ({ one }) => ({
  gig: one(gigs, { fields: [packages.gigId], references: [gigs.id] }),
}));

export const faqsRelations = relations(faqs, ({ one }) => ({
  gig: one(gigs, { fields: [faqs.gigId], references: [gigs.id] }),
}));

export const tagsRelations = relations(tags, ({ one }) => ({
  gig: one(gigs, { fields: [tags.gigId], references: [gigs.id] }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  gig: one(gigs, { fields: [reviews.gigId], references: [gigs.id] }),
}));

export const snapshotsRelations = relations(snapshots, ({ one, many }) => ({
  gig: one(gigs, { fields: [snapshots.gigId], references: [gigs.id] }),
  changes: many(changes),
}));

export const changesRelations = relations(changes, ({ one }) => ({
  gig: one(gigs, { fields: [changes.gigId], references: [gigs.id] }),
  snapshot: one(snapshots, { fields: [changes.snapshotId], references: [snapshots.id] }),
}));
