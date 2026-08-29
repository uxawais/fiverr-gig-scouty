# RESUME PROMPT — Fiverr Gig Scout (continue existing repo, do NOT start new)

You are resuming a partially-built project in this folder:
`C:\Users\awais\OneDrive\Documents\Ai\AntiGravity\Fiverr Extractor`

First, read `PROMPT.md` (full original spec) and `RESUME_FOR_HY4.md` (prior status brief) in this folder. This file is the current state + exact remaining work.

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
Git history (3 commits):
  - `875e766` Phase 1 complete (scaffold)
  - `6c6f9d6` Phase 2 complete — gig + seller parsers fixed, **71/71 Vitest tests green**
  - `f5a2068` Phase 3 complete — all API routes, rate limiter, caching, snapshots, change detection, import/export
Working tree has UNCOMMITTED Phase 4 changes (review them, then commit):
  - M `src/app/api/gigs/route.ts`
  - M `src/app/globals.css` (+458 lines — full dark theme)
  - M `src/app/page.tsx` (now renders the Dashboard instead of redirecting)
  - NEW `src/components/Dashboard.tsx`, `AnalyzePanel.tsx`, `PasteImport.tsx`, `ui.tsx`
  - NEW `src/lib/client-api.ts`, `src/lib/queries.ts`, `src/lib/types.ts`

- Phase 1 Scaffold — COMPLETE (committed).
- Phase 2 Parser — COMPLETE. `gig-parser.test.ts` 42/42 + `seller-parser.test.ts` 29/29 = 71/71 PASSING.
- Phase 3 API — COMPLETE. All 15 routes present under `src/app/api/`: analyze, sellers/lookup, sellers/deep-scan, parse-paste, gigs, gigs/[id], sellers, sellers/[id], compare, export/[format], import, settings, fetch-log, health, auth.
- Phase 4 UI — ~50% (UNCOMMITTED). The **library/dashboard page works**: `/` → server component loads gigs+sellers+settings and renders `<Dashboard>` with AnalyzePanel (URL paste), PasteImport, and ui primitives, wired to `lib/queries.ts` + `lib/client-api.ts` + `lib/types.ts`, with the full dark CSS theme. **NOT YET BUILT:** the four detail pages — `/gigs/[id]` (full gig report + change feed + price/rating history chart from snapshots), `/sellers/[id]` (profile + catalog + deep-scan progress queue + POSITIVE/NEGATIVE review tabs), `/compare` (sticky side-by-side), `/settings` (Jina key, stagger, TTL, paste-import, JSON export/import, clear cache, fetchLog view).
- Phase 5 Deploy prep — 0%. No README.md (`.env.example` exists, lists DATABASE_URL, AUTH_SECRET, AUTH_URL, ADMIN_EMAIL, ADMIN_PASSWORD, JINA_API_KEY).
- Phase 6 Verify — 0%. Parser tests green; no `next build`/typecheck run; no browser end-to-end check.

## REMAINING WORK (in order)
1. **Commit** the uncommitted Phase 4 dashboard work with a clear message (e.g. `phase 4 wip: dashboard/library wired`).
2. **Phase 4 — finish the 4 detail pages** listed above, reusing existing `lib/client-api.ts` / `lib/queries.ts` / `components/ui.tsx` and the dark theme tokens in `globals.css`. Include skeleton/empty/error states + a print stylesheet (light theme, multi-page report). WCAG 2.2 AA (body text ≥4.5:1, ratings shown color+number, visible focus rings, aria-live fetch progress, reflow to 320px, prefers-reduced-motion). No purple gradients / generic AI-slop look.
3. **Phase 5 — README.md** with exact numbered steps: user creates GitHub repo + push; creates Neon project → copies connection string; imports repo in Vercel; sets env vars; deploys; runs `npm run db:push` (or drizzle-kit migrate) against Neon; logs in with seeded admin. State estimated monthly cost $0 (Neon free + Vercel Hobby).
4. **Phase 6 — Verify**: run `npm test` (must stay 71/71 green); run `npm run build` / `npx tsc --noEmit` to confirm it compiles; then browser-verify the running app per `PROMPT.md` §9 integration tests (analyze the 4 fixture URLs → second analysis served from cache with 0 proxy calls via `fetchLog` source='cache'; force refresh creates a new snapshot; seller lookup + deep-scan progress; CSV/JSON export; comparison table; logged-out `/` → `/login`).

## GROUND-TRUTH (PROMPT.md §9 — for any added tests)
- zishrat11 → 4.2(12), $5/$10/$15, all revisions Unlimited, tags [clothing,designing,label,graphics design,price], 0 FAQs, Ishrat Zahan L1 Bangladesh Nov 2017, profile 4.8(229), review simonbooth678 GB 3.3★, subScores{4.5,4.5,3.5}, priceWithFees 8.78.
- beenarahim → 5.0(1), $10/$15/$40, rev 4/U/U, deliver 1d×3, items 1/2/5, concepts 1/2/5, FAQ "How much time does it take to get the designs?", tags [tag design,clothing label,clothing tag,neck label,hang tag], Maaz Haider L1 Pakistan Jun 2024, profile 4.8(120), priceWithFees 14.05, review thegoodguy44 w/ seller response.
- hhpjhfddfg → 5.0(1), $5/$10/$15, 2d/4d/5d, 2 FAQs, tags "not displayed", Pasidu M Sri Lanka Oct 2023, profile 4.9(11), level null (proxy omits packages table → packages=[] is correct).
- margalla123 → 5.0(1), $10/$20/$30, tags [clothing labels,hang tag design,clothing tags], Adnan Hanif L1 Pakistan Sep 2022, profile 4.9(17), Basic desc "3 Revisions" while table revisions Unlimited (store BOTH).
- Seller lookup zishrat11 → catalog includes design-barcode-label-sticker-hangtag-price-tag-etc 4.8(142) from $9.

## HOW TO WORK
- The human (Awais) is a non-coder — operate autonomously; don't ask him to run commands or read code. Report progress in plain English.
- Work phase by phase; commit after each phase. Run `npm test` frequently; `npm run dev` to smoke-test.
- Do NOT create external accounts (GitHub/Neon/Vercel) — prepare code + README only.
- Keep the same approach/stack for all follow-up work on this project.
