# RESUME PROMPT — Fiverr Gig Scout (continue existing repo, do NOT start new)

You are resuming a partially-built project. Continue the EXISTING repo at:
`C:\Users\awais\OneDrive\Documents\Ai\AntiGravity\Fiverr Extractor`

The full original spec is in `PROMPT.md` in that folder — read it first. This file is a compact state summary + the exact remaining work.

---

## WHAT THIS IS
"Fiverr Gig Scout" — a hosted, login-protected full-stack web app that researches ANY Fiverr gig or seller. User pastes Fiverr gig URLs or a seller username → app fetches via a reader proxy, extracts structured data (titles, descriptions, package pricing, FAQs, tags, reviews, seller profiles, full gig catalogs), lets the user compare gigs, track price/rating changes over time, and export reports (CSV/JSON). Four real gigs exist ONLY as parser regression-test fixtures (never hardcoded).

## STACK (fixed — do not substitute)
Next.js 15 App Router + TypeScript strict · Postgres (Neon serverless) + Drizzle ORM (drizzle-kit migrations) · Auth.js (NextAuth v5), Credentials provider, single seeded admin (env ADMIN_EMAIL/ADMIN_PASSWORD) · Recharts for history charts · Vitest for parser unit tests · Deploy Vercel Hobby (secrets via env, no cron/workers) · hand-written CSS (custom properties), Fiverr-green #1dbf73 accent, dark "research desk" aesthetic.

## CRITICAL FETCHING RULES (must follow)
- ALL Fiverr data fetched SERVER-SIDE only through `https://r.jina.ai/{full-fiverr-url}` → cleaned markdown.
- NEVER fetch fiverr.com directly. NO evasion: no proxy rotation, no fingerprint spoofing, no CAPTCHA handling, no headless browsers.
- Optional Jina key via settings table (Authorization: Bearer). Free tier ≈20 req/min.
- Rate control: server token bucket max 15 req/min, 3000–5000ms stagger, one at a time, single retry after 5s if truncated.
- Caching: check DB for a snapshot newer than TTL (default 24h) before any network call; serve cached with a "Force refresh" button.
- Timeouts 45s; on failure return structured error the UI maps to a "Paste content instead" action.

## CURRENT STATE (verified by running `npm test`)
Git: one commit `875e766` "phase 1 complete, phase 2 partial". Working tree has an UNCOMMITTED modified `src/lib/parser/gig-parser.ts` and UNTRACKED `src/lib/parser/__tests__/`. Commit after tests go green.

- Phase 1 Scaffold — COMPLETE (committed). `npm run dev` boots; login page exists.
- Phase 2 Parser — ~75%:
  - `src/lib/parser/gig-parser.ts` (590 ln) + `utils.ts` (119 ln) — COMPLETE. `gig-parser.test.ts` = 40/40 PASSING.
  - `src/lib/parser/seller-parser.ts` (187 ln) — WRITTEN but BROKEN: `seller-parser.test.ts` = 0/9 PASSING.
  - Fixtures in `src/lib/parser/__fixtures__/`: zishrat11-price-tag.md, zishrat11-profile.md, beenarahim-clothing-tags.md, hhpjhfddfg-luxury-tags.md, margalla123-clothing-labels.md.

### Seller parser failures — root cause to fix
The regexes in `seller-parser.ts` don't match the real `zishrat11-profile.md` fixture:
  - `parseMemberSince` expects `Member since**…**` → returns null (format mismatch).
  - `parseGigCatalog` gig-card regex matches 0 cards → `gigCatalog.length` 0 (test expects ≥2, incl. slug containing `design-barcode-label-sticker-hangtag-price-tag-etc`, rating 4.8, reviews 142, from $9).
  - `parseDisplayName` / `parseProfileRating` may also mis-handle the real markdown.
FIX: open `src/lib/parser/__fixtures__/zishrat11-profile.md`, inspect actual headings/format, then CORRECT the regexes in `seller-parser.ts`. Do NOT edit the fixtures — they are ground truth from real Fiverr pages. Return null for genuinely absent fields (PROMPT.md §6: "MISSING data is data").

### Known data gaps (document, don't hack)
  - hhpjhfddfg gig: proxy omits the "Compare packages" table → `packages = []` is correct (test accepts it).
  - Reviews are page-1 only (public) — store totals vs visible.

## REMAINING WORK
Phase 3 — API (not started): build `src/app/api/` routes (all under auth except /api/auth/* and /api/health):
  POST /api/analyze {urls[]} · POST /api/sellers/lookup {username} · POST /api/sellers/deep-scan {sellerId} · POST /api/parse-paste {rawText,url?} · GET /api/gigs · GET /api/gigs/:id · GET /api/sellers/:id · GET /api/compare?ids= · GET /api/export/:format (csv|json) · GET/PUT /api/settings · GET /api/health (done).
  Server-side: rate limiter, DB caching/TTL, snapshot creation on each successful fetch, change detection (diff rating, reviewsCount, per-package price/deliveryDays/revisions, tags set, descriptionHash → write `changes` rows), fetchLog writes.
  (Prior-plan review note: also add GET /api/sellers for listing, and POST /api/import for JSON library import used by Settings.)

Phase 4 — UI (only /login exists; `src/app/page.tsx` is a placeholder redirect to /login): build dark "research desk" pages —
  / (dashboard library: search/filters by tag·price·rating·country, cache-age badge, Force refresh, Paste import) · /gigs/[id] (full report + change feed + price/rating history chart from snapshots) · /sellers/[id] (profile + catalog + deep-scan progress queue + POSITIVE(4–5★)/NEGATIVE(1–3★) review tabs with counts) · /compare (sticky side-by-side) · /settings (Jina key, stagger, TTL, paste-import, JSON export/import, clear cache, fetchLog view). Include skeleton/empty/error states + print stylesheet. WCAG 2.2 AA (body text ≥4.5:1, ratings color+number, visible focus, aria-live progress, reflow 320px, prefers-reduced-motion). No purple gradients / AI-slop look.

Phase 5 — Deploy prep: README.md with exact numbered steps (user creates GitHub repo, Neon project, Vercel import, env vars, migration, login). `.env.example` already lists DATABASE_URL, AUTH_SECRET, AUTH_URL, ADMIN_EMAIL, ADMIN_PASSWORD, JINA_API_KEY.

Phase 6 — Verify: `npm test` green; then browser-verify per PROMPT.md §9 integration tests (analyze 4 URLs → second run served from cache with 0 proxy calls via fetchLog source='cache'; force refresh snapshot; seller lookup + deep-scan progress; CSV/JSON export; compare table; logged-out / → /login).

## GROUND-TRUTH (PROMPT.md §9 — for any added tests)
- zishrat11 → 4.2(12), $5/$10/$15, all revisions Unlimited, tags [clothing,designing,label,graphics design,price], 0 FAQs, Ishrat Zahan L1 Bangladesh Nov 2017, profile 4.8(229), review simonbooth678 GB 3.3★, subScores{4.5,4.5,3.5}, priceWithFees 8.78.
- beenarahim → 5.0(1), $10/$15/$40, rev 4/U/U, deliver 1d×3, items 1/2/5, concepts 1/2/5, FAQ "How much time…", tags [tag design,clothing label,clothing tag,neck label,hang tag], Maaz Haider L1 Pakistan Jun 2024, profile 4.8(120), priceWithFees 14.05, review thegoodguy44 w/ seller response.
- hhpjhfddfg → 5.0(1), $5/$10/$15, 2d/4d/5d, 2 FAQs, tags "not displayed", Pasidu M Sri Lanka Oct 2023, profile 4.9(11), level null.
- margalla123 → 5.0(1), $10/$20/$30, tags [clothing labels,hang tag design,clothing tags], Adnan Hanif L1 Pakistan Sep 2022, profile 4.9(17), Basic desc "3 Revisions" while table revisions Unlimited (store BOTH).
- Seller lookup zishrat11 → catalog includes design-barcode-label-sticker-hangtag-price-tag-etc 4.8(142) from $9.

## HOW TO WORK
- The human (Awais) is a non-coder — operate autonomously, don't ask him to run commands or read code. Report progress in plain English.
- Work phase by phase: finish Phase 2 (green tests) → commit → Phase 3 → Phase 4 → Phase 5/6.
- Keep the same model for all follow-up work on this project.
- Do NOT create external accounts (GitHub/Neon/Vercel) — prepare code + README only.
- Run `npm test` frequently; `npm run dev` to smoke-test.
