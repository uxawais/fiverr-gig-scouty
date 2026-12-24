# Fiverr Gig Scout

**Fiverr Gig Scout** is a hosted competitive research and intelligence platform for analyzing Fiverr gigs and sellers.

> **Public access:** There is no login. Anyone who can reach the app can read, export, modify or delete shared data, change settings and use the configured Reader quota. Restrict network access if the library is private.

User pastes Fiverr gig URLs or a seller username → the app fetches data server-side via reader proxy (`r.jina.ai`), extracts structured data (titles, descriptions, package matrices, FAQs, tags, reviews, seller profiles, complete gig catalogs), tracks price/rating changes over time with snapshots, and provides side-by-side comparison tables and exports (CSV/JSON).

---

## Features

- **Automated Extraction**: Clean extraction of 3-tier pricing matrices, delivery times, revisions, features, descriptions, FAQs, tags, and reviews.
- **Change Tracking**: Snapshots record every re-fetch; automatic diffing highlights price, revisions, rating, and description changes over time with interactive history charts.
- **Seller Intelligence** — View a seller's catalog, open individual gig reports and inspect positive and negative reviews.
- **Side-by-Side Comparison**: Compare up to 6 gigs across all tiers and features in a sticky matrix.
- **Serverless-Safe & Rate-Controlled**: In-process token bucket (15 req/min, 4s stagger), automated caching (24h TTL), and manual paste-fallback when proxy is blocked.
- **Export & Backup** — Export current reports as CSV or JSON and restore JSON as new snapshots. Settings and snapshot history stay in PostgreSQL.

---

## Technology Stack

- **Framework** — Next.js 16 (App Router, React 19, TypeScript strict mode)
- **Cloudflare Edge Adapter**: `@opennextjs/cloudflare` + `wrangler`
- **Database**: PostgreSQL on [Neon Serverless](https://neon.tech) with [Drizzle ORM](https://orm.drizzle.team)
- **Charts**: Recharts
- **Testing** — Vitest
- **Hosting** — Cloudflare Workers

---

## Deploy to Cloudflare Workers

The dashboard and API routes run in the OpenNext Worker. Publishing only `.open-next/assets` as a Pages site leaves those routes out. If you already created a Pages project, create a Worker for this repository and verify its workers.dev address before moving your custom domain.

### Prepare Neon

Use Node 24 and run `npm ci`. Copy `.env.example` to `.env.local` for local setup. Use the TLS connection string for the same Neon database and branch in setup and on the Worker.

Set `DATABASE_URL` locally. For a new database run `npm run db:push`. Optionally run `npm run db:seed` to initialize default settings. Existing installations need no migration. The legacy users table is unused and preserved.

### Publish the Worker

1. In **Workers & Pages**, create a **Worker** connected to the GitHub repository. Use the root directory and Worker name `fiverr-gig-scouty`. If you rename it, update both `name` and the self-reference service in `wrangler.jsonc`.
2. Set the build variable `NODE_VERSION` to `24`. Use `npm run build` for the build command and `npx wrangler deploy` for the deploy command. Workers Builds sets `WORKERS_CI=1`, so the build generates the OpenNext config, Worker and assets. For an explicit build command on any CI service, use `npm run build:cloudflare`.
3. Under **Settings → Domains & Routes**, confirm the Worker's `workers.dev` address is enabled or add a custom domain.
4. Under **Settings → Variables and Secrets** for the deployed Worker, set the runtime values below. Deploy the changes. Wrangler preserves dashboard variables on future deployments.

| Name | Worker setting |
| --- | --- |
| `DATABASE_URL` | Secret with the Neon connection string |
| `JINA_API_KEY` | Optional secret for Jina Reader. A key saved in Settings takes precedence. |

For CLI deployments, run `npx wrangler login` and `npm run deploy:cloudflare`. Configure the same runtime values in the dashboard. Check the plan's CPU and subrequest limits if Cloudflare reports error 1102 or large imports fail. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)

If deployment reports “Could not find compiled Open Next config,” check the branch and commit shown at the start of the build log. Deploy a commit that includes the Workers build scripts and confirm the log says `OpenNext build complete` before the deploy step.

### Verify the deployment

Open `/api/health` on the Worker domain. HTTP 200 with `{"ok":true}` means the app can reach a database with the expected tables. For HTTP 503, use the returned reason.

| Reason | Action |
| --- | --- |
| `missing_configuration` | Check the deployed Worker's `DATABASE_URL` secret. |
| `database_unavailable` | Check the Neon connection string, role and database availability. |
| `schema_incomplete` | Run `npm run db:push` against the same database. |

Open the library, analyze one gig and open its report. Reload the library to confirm persistence. If Reader returns a blocked or incomplete page, select **Paste content instead**, provide the original gig URL and paste the page text or Reader Markdown. Plain text may omit package details. A refresh that loses all previously saved prices is rejected.

## Local development

Use the Neon setup above. Start Next.js with `npm run dev`. For a Worker preview, put the runtime settings in `.dev.vars` and run `npm run preview:cloudflare`.

Run `npm test`, `npm run lint` and `npx tsc --noEmit`. To check the deployable artifact locally, run `npm run build:cloudflare` followed by `npx wrangler deploy --dry-run`.
