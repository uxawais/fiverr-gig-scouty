# Fiverr Gig Scout

**Fiverr Gig Scout** is a hosted, login-protected competitive research and intelligence platform for analyzing Fiverr gigs and sellers.

User pastes Fiverr gig URLs or a seller username → the app fetches data server-side via reader proxy (`r.jina.ai`), extracts structured data (titles, descriptions, package matrices, FAQs, tags, reviews, seller profiles, complete gig catalogs), tracks price/rating changes over time with snapshots, and provides side-by-side comparison tables and exports (CSV/JSON).

---

## Features

- **Automated Extraction**: Clean extraction of 3-tier pricing matrices, delivery times, revisions, features, descriptions, FAQs, tags, and reviews.
- **Change Tracking**: Snapshots record every re-fetch; automatic diffing highlights price, revisions, rating, and description changes over time with interactive history charts.
- **Seller Intelligence**: Profiles, catalog deep-scan with progress queue, and positive vs. negative review classification with keyword complaint diagnostics.
- **Side-by-Side Comparison**: Compare up to 6 gigs across all tiers and features in a sticky matrix.
- **Serverless-Safe & Rate-Controlled**: In-process token bucket (15 req/min, 4s stagger), automated caching (24h TTL), and manual paste-fallback when proxy is blocked.
- **Export & Backup**: CSV and JSON exports, plus zero-network JSON library restore.

---

## Technology Stack

- **Framework**: Next.js 15 (App Router, React 19, TypeScript strict mode)
- **Cloudflare Edge Adapter**: `@opennextjs/cloudflare` + `wrangler`
- **Database**: PostgreSQL on [Neon Serverless](https://neon.tech) with [Drizzle ORM](https://orm.drizzle.team)
- **Authentication**: Auth.js v5 (NextAuth.js Credentials provider, Edge-compatible middleware)
- **Charts**: Recharts
- **Testing**: Vitest (71/71 parser test suite)
- **Hosting**: Cloudflare Workers/Pages or Vercel (Hobby Tier — $0/month estimated cost)

---

## Deploy to Cloudflare (Step-by-Step)

Estimated Monthly Cost: **$0.00** (Neon Free Tier + Cloudflare Free Tier).

### Step 1: Push Code to GitHub

1. Create a new repository on [GitHub](https://github.com/new) (e.g. `fiverr-gig-scout`).
2. Push your project to GitHub:
   ```bash
   git remote add origin https://github.com/<your-username>/fiverr-gig-scout.git
   git branch -M main
   git push -u origin main
   ```

### Step 2: Create a Free Neon Database

1. Log in to [Neon Console](https://console.neon.tech).
2. Create a new Project named `fiverr-gig-scout`.
3. Copy the Postgres connection string (`postgresql://user:pass@ep-xyz.neon.tech/neondb?sslmode=require`).

### Step 3: Option A — Deploy via Cloudflare Dashboard (Recommended)

1. Open the [Cloudflare Dashboard](https://dash.cloudflare.com) and go to **Compute (Workers & Pages)**.
2. Click **Create** > **Pages** > **Connect to Git**.
3. Select your `fiverr-gig-scout` repository and click **Begin setup**.
4. Configure the build settings:
   - **Framework preset**: `None` (or `Next.js`)
   - **Build command**: `npx @opennextjs/cloudflare build`
   - **Build output directory**: `.open-next/assets`
5. In **Environment Variables**, add the following variables:

| Variable | Description | Example |
| :--- | :--- | :--- |
| `DATABASE_URL` | Neon Postgres Connection String | `postgresql://user:pass@ep-xyz.neon.tech/neondb?sslmode=require` |
| `AUTH_SECRET` | 32+ character random secret | Generate with `openssl rand -base64 32` or any secret generator |
| `AUTH_URL` | Your Cloudflare URL | `https://fiverr-gig-scout.pages.dev` |
| `ADMIN_EMAIL` | Admin login email | `admin@yourdomain.com` |
| `ADMIN_PASSWORD` | Admin login password | `YourStrongPassword123!` |
| `JINA_API_KEY` | *(Optional)* Jina Reader API key | `jina_...` |

6. Click **Save and Deploy**.

### Step 3: Option B — Deploy via Wrangler CLI

If you prefer deploying directly from your computer terminal:

1. Log in to your Cloudflare account in the terminal:
   ```bash
   npx wrangler login
   ```
2. Set your production secrets on Cloudflare:
   ```bash
   npx wrangler secret put DATABASE_URL
   npx wrangler secret put AUTH_SECRET
   npx wrangler secret put AUTH_URL
   npx wrangler secret put ADMIN_EMAIL
   npx wrangler secret put ADMIN_PASSWORD
   ```
3. Build and deploy:
   ```bash
   npm run deploy:cloudflare
   ```

### Step 4: Run Database Migrations & Seed Admin

From your local machine (with `DATABASE_URL`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in your `.env.local`):

1. Push the database schema to your Neon database:
   ```bash
   npm run db:push
   ```
2. Seed the admin user and default settings:
   ```bash
   npm run db:seed
   ```

### Step 5: Log In and Start Using

1. Open your deployed Cloudflare URL (`*.pages.dev` or `*.workers.dev`).
2. Log in with your `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
3. Paste Fiverr gig URLs or seller usernames to start extracting data!

---

## Alternative: Deploy to Vercel

1. Log in to [Vercel](https://vercel.com) and click **"Add New Project"**.
2. Select your `fiverr-gig-scout` repository and click **Import**.
3. Add the same environment variables (`DATABASE_URL`, `AUTH_SECRET`, `AUTH_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`).
4. Click **Deploy**.

---

## Local Development

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and set your credentials:
   ```bash
   cp .env.example .env.local
   ```
3. Push schema to database and seed:
   ```bash
   npm run db:push
   npm run db:seed
   ```
4. Run unit test suite:
   ```bash
   npm test
   ```
5. Start development server:
   ```bash
   npm run dev
   ```
6. Open [http://localhost:3000](http://localhost:3000) in your browser.
