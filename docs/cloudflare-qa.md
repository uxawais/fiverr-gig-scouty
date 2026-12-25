# Scouty Cloudflare verification

## Scope

Independent verification of the Material 3 review branch. The production Next.js build was packaged by OpenNext and Wrangler, then run in local workerd (Miniflare). The same compatibility flags, static assets and self-reference binding were used. A fresh disposable PostgreSQL-compatible database (PGlite, using the app schema) and a Reader fixture served all data calls. No deployed service, live research, account settings, or real Reader quota was used.

## Observed checks

| Area | Observed result |
| --- | --- |
| Build | 79 tests, lint, TypeScript, optimized Next build, OpenNext bundle and Wrangler dry run passed. |
| Worker routing | Health returned 200 with the test database and 503 without its connection setting. Wrangler local preview served the built CSS byte-for-byte. Library, settings, compare, detail and old login redirect worked without sign-in; missing reports returned 404. |
| Library and reports | Search, tag/country/rating/price filters, details, packages, FAQ, ratings history, seller catalog, review filters and navigation passed in Chromium. |
| Add research | Reader success, cache hit, duplicate input, forced refresh, seller lookup and catalog, pasted page fallback for gigs and sellers, and blocked/rate-limited/truncated responses passed. |
| Comparisons and backups | Selection/order, CSV/JSON, selected export, backup restore, settings/key masking, fetch activity, and scoped/reset deletes passed against disposable data. An incomplete refresh preserved prices in details, compare, export, and restore. |
| Responsive and keyboard | Checked 320/390 px and desktop, plus 599/600 and 999/1000 transitions. Navigation and compare selection survived resizing. Dialog trapped keyboard focus and Escape returned focus. No horizontal page overflow or browser JS errors in the suite. |
| Larger operations | Nine fresh gigs completed as 5 + 4, and 30 backup rows restored as 15 + 15. A simulated second-chunk failure reported the 15 already saved. |

## Why the UI sends smaller requests

The old single-request behavior used 55 outbound calls for nine fresh gigs, and 61 for a 30-gig restore. [Workers Free allows 50 external subrequests per invocation](https://developers.cloudflare.com/workers/platform/limits/#subrequests). The interface keeps the existing 25-link and 500-row submission limits while sending sequential batches of up to 5 gigs for analysis or 15 rows for backups. Direct API callers on Workers Free should use the same smaller batches.

## Release boundary

These are local runtime and browser results, not production verification. Cloudflare plan-specific CPU/startup limits, the deployed database connection, real Reader responses/quota, and actual release routing need a hosted acceptance check. Nothing was deployed, merged, or changed in production.

Local build commands: `npm ci`, `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build:cloudflare`, and `npx wrangler deploy --dry-run --outdir <disposable-directory>`. Use `wrangler dev --local` with isolated test services, never production bindings, for write checks.
