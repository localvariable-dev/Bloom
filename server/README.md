# BLOOM Backend — Cloudflare Workers + D1 + Hono

Free-tier Cloudflare backend for the BLOOM menstrual health and wellness application.

## Stack

- **Cloudflare Workers** — Serverless API runtime
- **Cloudflare D1** — SQLite database with migrations
- **Hono** — Lightweight TypeScript API router & middleware
- **Cloudflare Pages** — Frontend hosting for the Vite React app

## Local Development

### 1. Install dependencies

From the project root and `server/` directory:

```bash
npm install
cd server && npm install
```

### 2. Configure local environment variables

```bash
# server/.dev.vars (already gitignored)
cp server/.dev.vars.example server/.dev.vars
```

Edit `server/.dev.vars` to set a local `SESSION_SECRET`.

In the root project directory, ensure `.env.local` points to the local Worker:

```bash
cp .env.example .env.local
# VITE_API_BASE_URL=http://localhost:8787
```

### 3. Apply D1 migrations locally

```bash
cd server
npm run db:migrate:local
```

### 4. Start the Worker and Vite frontend

Terminal 1 (Backend Worker on `http://localhost:8787`):

```bash
cd server
npm run dev
```

Terminal 2 (Frontend Vite dev server on `http://localhost:5173`):

```bash
npm run dev
```

## Production Deployment (Cloudflare Free Tier)

### 1. Create the production D1 database

```bash
cd server
npx wrangler d1 create bloom-db
```

Copy the returned `database_id` into `server/wrangler.jsonc` under `d1_databases[0].database_id`.

### 2. Set production secrets and variables

```bash
cd server
npx wrangler secret put SESSION_SECRET
```

Update `server/wrangler.jsonc` `vars`:
- `FRONTEND_ORIGIN`: your Cloudflare Pages URL (e.g. `https://bloom.pages.dev`)
- `COOKIE_SECURE`: `"true"` (required for `Secure; SameSite=None` cookies across `pages.dev` and `workers.dev`)

### 3. Apply production D1 migrations & deploy the Worker

```bash
cd server
npm run db:migrate:remote
npm run deploy
```

### 4. Deploy the Vite frontend to Cloudflare Pages

Set `VITE_API_BASE_URL` to your deployed Worker URL (e.g. `https://bloom-api.<subdomain>.workers.dev`), then build and deploy:

```bash
VITE_API_BASE_URL=https://bloom-api.<subdomain>.workers.dev npm run build
npx wrangler pages deploy dist --project-name bloom
```
