BUILD TASK: "Fiverr Gig Scout" — a HOSTED, full-stack competitive research platform for Fiverr
gigs and sellers. Work in this folder: C:\Users\awais\OneDrive\Documents\Ai\AntiGravity\Fiverr Extractor

## 1. MISSION
A private, login-protected web app that researches ANY Fiverr gig or seller (never hardcoded
to specific gigs): paste gig URLs or a seller username, get full extracted data (titles,
descriptions, package pricing, FAQs, tags, reviews, seller profiles, complete gig catalogs),
compare gigs, track price/rating changes over time, and export reports. Four real gigs exist
only as regression-test fixtures (section 9).

## 2. STACK (fixed decisions — do not substitute)
- Next.js 15 App Router + TypeScript, strict mode
- Postgres on Neon (serverless) + Drizzle ORM (drizzle-kit migrations)
- Auth.js (NextAuth v5) — Credentials provider, single seeded admin (email+password from env)
- Recharts for history charts
- Vitest for parser unit tests
- Deploy target: Vercel (Hobby). All secrets via env vars. No background workers, no cron.
- Styling: hand-written CSS (CSS custom properties), no Tailwind requirement. Google Fonts
  allowed via link tags with system fallbacks.

## 3. FETCHING STRATEGY (critical)
- ALL Fiverr data is fetched SERVER-SIDE exclusively through the reader proxy:
  https://r.jina.ai/{full-fiverr-url} → returns cleaned markdown (HTTP 200, text/plain).
  NEVER request fiverr.com directly. NEVER add evasion engineering: no proxy rotation, no
  fingerprint spoofing, no CAPTCHA handling, no headless browsers. If fetching fails, use
  the paste fallback (section 5), nothing else.
- Optional Jina API key (settings table, sent as "Authorization: Bearer <key>") for higher
  limits; free tier ≈ 20 req/min (headers x-ratelimit-limit / x-ratelimit-remaining).
- Rate control: server-side token bucket, max 15 req/min, 3000–5000ms stagger, one request
  at a time, single retry after 5s if a section appears truncated (Fiverr renders
  inconsistently between fetches).
- Caching: before any network call, check DB for a snapshot of that gig newer than the
  configured TTL (default 24h) → serve from DB with a "cached" badge + "Force refresh"
  button. Cache hits cost ZERO network calls.
- Timeouts: wrap fetches at 45s; on failure return a structured error with a code that the
  UI maps to a "Paste content instead" action.

## 4. DATA MODEL (Drizzle schema — implement exactly)
users(id, email unique, passwordHash)
sellers(id, username unique, displayName, title, level nullable, rating numeric, reviewsCount int,
        country, memberSince nullable, avgResponse nullable, lastDelivery nullable,
        languages jsonb, bio text, hourlyRate nullable, clients jsonb, createdAt, updatedAt)
gigs(id, sellerId FK nullable, username, slug, unique(username, slug), gigId nullable, title,
     categoryPath jsonb, labelTypes jsonb, description text, aiSummary nullable, rating numeric,
     reviewsCount int, starBreakdown jsonb {5,4,3,2,1}, subScores jsonb nullable {communication,
     quality, value}, media jsonb {images int, hasVideo bool, pdfSamples []},
     moreFromSeller jsonb [{slug,title,rating,reviewsCount,fromPrice}], firstSeenAt, updatedAt)
packages(id, gigId FK, tier text('basic'|'standard'|'premium'), badgeName, price numeric,
         priceWithFees nullable, deliveryDaysText, revisions, items nullable, concepts nullable,
         features jsonb, descriptionText)
faqs(id, gigId FK, question, answer, orderIdx)
tags(id, gigId FK, tag)
reviews(id, gigId FK, buyer, country, stars int, ageText, text, pricePaid nullable,
        durationText nullable, sellerResponse nullable, hasFiles bool, files jsonb, fetchedAt)
snapshots(id, gigId FK, takenAt, rating, reviewsCount, packagesJson jsonb, tagsJson jsonb,
          descriptionHash)
changes(id, gigId FK, snapshotId FK, field, oldValue, newValue, detectedAt)
fetchLog(id, targetType, target, source('proxy'|'paste'|'cache'), status, error nullable,
         durationMs, createdAt)
settings(key primary key, value text)  -- jinaApiKey (store as-is; it is user-supplied),
                                       -- staggerMs default 4000, cacheTtlHours default 24

## 5. API SURFACE (all under auth except /api/auth/* and /api/health)
POST /api/analyze          { urls: string[] } — validate host fiverr.com, dedupe; response is
                           per-URL: { status:'fresh'|'updated'|'error', gigId?, error?, reason? }
POST /api/sellers/lookup   { username } — normalize to https://www.fiverr.com/{username};
                           returns profile + gig catalog (moreFromSeller-equivalent parsed from
                           the profile page's gig cards)
POST /api/sellers/deep-scan { sellerId } — returns the seller's gig URL list ONLY. The CLIENT
                           then loops POST /api/analyze per gig with progress UI (keeps each
                           request short — no serverless timeouts, no workers)
POST /api/parse-paste      { rawText, url? } — run parser with zero network calls; mark source
GET  /api/gigs             list with minimal fields + latest snapshot age
GET  /api/gigs/:id         full relations + reviews + faqs + tags + snapshots + changes
GET  /api/sellers/:id      seller + gigs
GET  /api/compare?ids=a,b  gigs with packages/tags/reviewsCount for the comparison table
GET  /api/export/:format   csv | json (csv: one row per package with gig metadata columns)
GET/PUT /api/settings      jinaApiKey, staggerMs, cacheTtlHours
GET  /api/health           public: { ok:true } for Vercel monitoring
Change detection: on every successful re-fetch, build a snapshot; diff rating, reviewsCount,
per-package price/deliveryDays/revisions, tags set, and descriptionHash against the previous
snapshot; write rows to `changes`. No previous snapshot → just insert the first one.

## 6. PARSER (server-side pure functions in src/lib/parser/ + unit tests)
Input is the proxy's markdown. Rules (validated against real pages):
- Doc title: "Title: <Username>: I will <title> for $<N> on fiverr.com"
- Description: block between "## About this gig" and the next "## " heading, line breaks kept
- Packages: markdown table under "## Compare packages". Header cells like
  "$5 **Basic****Silver**" → {price, tier, badgeName}. Feature rows "Front & back design",
  "3D mockup", "Source file" (✔ vs empty). Rows "Number of items", "Design concepts",
  "Revisions" (may be "Unlimited"), "Delivery Time" (may contain express "(+$20)"), "Total".
- Sidebar fees-included price: "$14.05 Service fees included" → priceWithFees of the
  selected tier, else null
- FAQ: alternating Q/A pairs under "## FAQ" until next "## " heading (0 pairs = no FAQ)
- Tags: bullets "*   [tag](https://www.fiverr.com/gigs/...)" under "## Related tags"
- Rating: "**4.2**(12 reviews)"; counts: "5 Stars(11)" … "1 Star(0)"
- Sub-scores: "Seller communication level **4.5**", "Quality of delivery **4.5**",
  "Value of delivery **3.5**"
- Seller fields: "From**Bangladesh**", "Member since**Nov 2017**",
  "Avg. response time**1 hour**", "Last delivery**3 weeks**", bare "Level 1" (absence → null),
  "Languages" followed by bold comma list, bio under "Get to know <Name>",
  hourly "**$7.39**/hour"
- Reviews: buyer username, country flag, star value, relative age, quoted text, "$50 Price",
  "Duration", optional "Seller's Response <text>", work-file names from cloudinary
  delivery/asset URLs (store names only)
- More-from-seller: hrefs /fiverr.com/{same-username}/{slug} followed by "**4.8**(142)" and
  "From$9" → {slug,title,rating,reviewsCount,fromPrice}
- Profile page (seller lookup): same field regexes; gig cards = links /fiverr.com/{username}/
  {slug} with "**rating**(count)" and "From$X"
- Strip all markdown artifacts (**bold**, [](), "Image N:" tokens) from every display field
- MISSING data is data: return explicit nulls / "not displayed" markers for no-FAQ, no-tags,
  no-level gigs. Never guess or fabricate.

## 7. UI PAGES (dark "research desk" aesthetic — analyst tool, not SaaS template)
Global: deep ink/graphite background, Fiverr-green #1dbf73 as SEMANTIC accent (positive
ratings, primary actions), warm amber for negative-reviews tab + warnings. WCAG 2.2 AA:
body text ≥4.5:1, ratings shown as color + number (never color alone), native
button/a/label, one h1 per page, visible focus rings, aria-live fetch progress, keyboard
operable, reflow to 320px, prefers-reduced-motion respected. Fonts: distinctive display
(e.g., Fraunces) + body (e.g., IBM Plex Sans) + mono (JetBrains Mono) for prices/URLs.
1. /login — minimal; seeded admin credentials from env ADMIN_EMAIL / ADMIN_PASSWORD
2. / (dashboard/library) — saved gigs & sellers, search + filters (tag, price, rating,
   country), cache-age badge per item, Force refresh, "Paste import" button
3. /gigs/[id] — full gig report: description, package table, FAQ, tags, reviews (with
   totals vs visible note), media, more-from-seller grid (each card → one-click analyze),
   change feed + price/rating history chart (from snapshots)
4. /sellers/[id] — profile card, gig catalog, deep-scan button with per-gig progress queue,
   POSITIVE (4–5★) vs NEGATIVE (1–3★) review tabs with counts always visible, every review
   labeled with its gig, recurring-complaint keyword summary for negatives
   (naive keyword buckets: late delivery, communication, quality, price, other)
5. /compare — multi-select from library → sticky side-by-side table
6. /settings — Jina key, stagger, TTL, paste-import, library JSON export/import, clear cache
States everywhere: skeleton loaders, empty states with instructions, error cards with the
paste-fallback CTA, "cached" badges. Print stylesheet: light theme, clean multi-page report.
No purple gradients, no generic AI-slop look.

## 8. BUILD ORDER (produce an Implementation Plan artifact covering these phases FIRST)
Phase 1 Scaffold: repo (git init), Next.js+TS, Drizzle + migrations, Auth.js, env.example,
        deployable skeleton (health route) — commit early
Phase 2 Parser: src/lib/parser + capture real markdown fixtures from the four section-9 gigs
        + Vitest suite asserting the expected values
Phase 3 API: analyze, sellers, deep-scan, parse-paste, compare, export, settings,
        rate limiter, caching, snapshots, change detection, fetchLog
Phase 4 UI: all seven pages + states
Phase 5 Deploy prep: README with exact deployment steps, seeded admin via env, .env.example
Phase 6 Verify: run Vitest; then browser-verify the running app end-to-end (section 9)

## 9. ACCEPTANCE TESTS
Unit (Vitest against captured fixtures):
1. zishrat11/do-price-tag-hang-tag-and-clothing-label-design → rating 4.2, reviewsCount 12;
   packages $5/$10/$15 (50/100/150 barcodes), delivery 1d/1d/2d, all revisions Unlimited;
   tags exactly [clothing, designing, label, graphics design, price]; faqs length 0;
   seller Ishrat Zahan, Level 1, Bangladesh, since Nov 2017, profile 4.8(229); includes
   review by simonbooth678 (GB) at 3.3 stars; subScores {communication:4.5, quality:4.5,
   value:3.5}; priceWithFees 8.78
2. beenarahim/design-clothing-tags-hang-tags-and-clothing-labels → 5.0(1); packages
   $10/$15/$40; revisions 4/Unlimited/Unlimited; delivery 1d×3; items 1/2/5; concepts 1/2/5;
   FAQ contains "How much time does it take to get the designs?"; tags [tag design,
   clothing label, clothing tag, neck label, hang tag]; Maaz Haider, Level 1, Pakistan,
   Jun 2024, profile 4.8(120); priceWithFees 14.05; review thegoodguy44 with seller response
3. hhpjhfddfg/luxury-custom-clothing-tags-hang-tag-neck-label-for-brands → 5.0(1); packages
   $5/$10/$15; delivery 2d/4d/5d; exactly 2 FAQs ("Do you provide print-ready files?",
   "Can you match my brand's color scheme?"); tags → explicit "not displayed"; Pasidu M,
   Sri Lanka, Oct 2023, profile 4.9(11), level null
4. margalla123/design-clothing-labels-and-hang-tags → 5.0(1); packages $10/$20/$30;
   tags [clothing labels, hang tag design, clothing tags]; Adnan Hanif, Level 1, Pakistan,
   Sep 2022, profile 4.9(17); Basic descriptionText mentions "3 Revisions" while table
   revisions = "Unlimited" → assert BOTH stored
5. Seller lookup fixture for username "zishrat11" → gig catalog includes
   design-barcode-label-sticker-hangtag-price-tag-etc with 4.8(142) from $9
Integration (browser, against the running app):
- Analyze all four URLs → reports render with the values above; second analysis of the same
  gig is served from cache with ZERO proxy calls (assert via fetchLog source='cache')
- Force refresh creates a new snapshot; if nothing changed, changes table gets no new row;
  UI shows snapshot count
- Seller lookup "zishrat11" → catalog renders; deep-scan lists ≥4 gig URLs with progress
- CSV and JSON downloads work; comparison table renders for two selected gigs
- Logged-out access to / redirects to /login

## 10. DEPLOYMENT — what you (agent) prepare vs what the USER does
You prepare: README.md with numbered steps, .env.example listing DATABASE_URL, AUTH_SECRET,
AUTH_URL, ADMIN_EMAIL, ADMIN_PASSWORD, (optional) JINA_API_KEY; push-ready git repo with a
clean initial commit; vercel-ready config. Do NOT attempt to create accounts.
User does (document exactly in README): create GitHub repo + push; create Neon project →
copy connection string; import repo in Vercel; set env vars (DATABASE_URL, AUTH_SECRET,
AUTH_URL, ADMIN_EMAIL, ADMIN_PASSWORD); deploy; run migration against Neon; log in.
Deployment notes: Neon free tier + Vercel Hobby are sufficient; state estimated monthly cost $0.

## 11. OUT OF SCOPE (do not build)
Scheduled/cron re-scans, background job queues, multi-user/roles, review pagination beyond
public page 1 (label totals vs visible), any Fiverr detection-evasion technique, mobile apps.

## 12. DELIVERABLES
1. Implementation Plan artifact (review before coding)
2. Working repo per sections 2–8 with passing tests
3. Browser verification evidence (screenshots) for section 9 integration tests
4. Walkthrough artifact: how to use each mode, env vars, deployment steps, how change
   tracking works, how to clear cache, known limitations (public-page data only, review
   pagination, proxy dependency)

---

MODEL NOTE: Run this task with Claude Opus 4.6 (Thinking) and keep the same model for all
follow-up work on this project.
