/**
 * View models shared between server components and client components.
 * These are plain JSON — every Date is serialised to an ISO string so it can
 * cross the server/client boundary without a custom serializer.
 */

export interface GigListItem {
  id: string;
  username: string;
  slug: string;
  title: string | null;
  rating: number | null;
  reviewsCount: number | null;
  sellerName: string | null;
  sellerCountry: string | null;
  sellerLevel: string | null;
  sellerId: string | null;
  updatedAt: string;
  firstSeenAt: string;
  snapshotCount: number;
  ageHours: number | null;
  tags: string[];
  minPrice: number | null;
  maxPrice: number | null;
  url: string;
}

export interface SellerListItem {
  id: string;
  username: string;
  displayName: string | null;
  level: string | null;
  rating: number | null;
  reviewsCount: number | null;
  country: string | null;
  memberSince: string | null;
  gigCount: number;
}

export interface PackageView {
  id: string;
  tier: 'basic' | 'standard' | 'premium';
  badgeName: string | null;
  price: number | null;
  priceWithFees: number | null;
  deliveryDaysText: string | null;
  revisions: string | null;
  items: string | null;
  concepts: string | null;
  features: Record<string, boolean> | null;
  descriptionText: string | null;
}

export interface FaqView {
  id: string;
  question: string;
  answer: string;
}

export interface ReviewView {
  id: string;
  buyer: string | null;
  country: string | null;
  stars: number | null;
  ageText: string | null;
  text: string | null;
  pricePaid: string | null;
  durationText: string | null;
  sellerResponse: string | null;
  hasFiles: boolean;
  files: string[];
  /** Annotated on the seller page so every review names its gig. */
  gigTitle?: string | null;
  gigSlug?: string | null;
}

export interface SnapshotView {
  id: string;
  takenAt: string;
  rating: number | null;
  reviewsCount: number | null;
}

export interface ChangeView {
  id: string;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  detectedAt: string;
}

export interface MoreFromSellerView {
  slug: string;
  title: string;
  rating: number | null;
  reviewsCount: number | null;
  fromPrice: number | null;
}

export interface GigDetail extends GigListItem {
  gigId: string | null;
  description: string | null;
  categoryPath: string[];
  labelTypes: string[];
  starBreakdown: Record<string, number> | null;
  subScores: { communication?: number; quality?: number; value?: number } | null;
  media: { images: number; hasVideo: boolean; pdfSamples: string[] } | null;
  moreFromSeller: MoreFromSellerView[];
  packages: PackageView[];
  faqs: FaqView[];
  reviews: ReviewView[];
  snapshots: SnapshotView[];
  changes: ChangeView[];
}

export interface SellerDetail {
  id: string;
  username: string;
  displayName: string | null;
  title: string | null;
  level: string | null;
  rating: number | null;
  reviewsCount: number | null;
  country: string | null;
  memberSince: string | null;
  avgResponse: string | null;
  lastDelivery: string | null;
  languages: string[];
  bio: string | null;
  hourlyRate: string | null;
  clients: string[];
  gigs: GigListItem[];
  reviews: ReviewView[];
}

/** Per-URL outcome returned by POST /api/analyze. */
export interface AnalyzeResultItem {
  url: string;
  status: 'fresh' | 'updated' | 'cached' | 'error';
  gigId?: string;
  code?: string;
  error?: string;
  changeCount?: number;
  isFirstSnapshot?: boolean;
  snapshotAgeHours?: number;
}

export interface FetchLogEntry {
  id: string;
  targetType: string | null;
  target: string | null;
  source: 'proxy' | 'paste' | 'cache';
  status: string | null;
  error: string | null;
  durationMs: number | null;
  createdAt: string;
}

/** Error codes the UI maps to a "Paste content instead" call to action. */
export interface ApiErrorBody {
  error: string;
  code?: string;
  retryable?: boolean;
}
