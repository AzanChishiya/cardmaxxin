# CardMaxxin

Premium minimalist multiplayer card games — Bluff, Teen Patti, Trumps, Sequence and the Uno family — with 4–7 seats, adaptive bots, party-code rooms and a ranked ladder from Iron to Immortal.

Made by Azan Hussain.

## Stack

- **Frontend:** Vite + React 18 + TypeScript, plain CSS design tokens, code-split routes.
- **Backend:** one runtime-neutral API core in `server/app.ts`, mounted by two thin entries:
  - `worker/index.ts` — Cloudflare Worker on D1 (Cloudflare Pages/Workers deployment).
  - `api/[...path].ts` — Vercel Node function on Postgres (`pg`).
- Every table is dealt, kept and advanced on the server; the browser only polls state and sends moves.

## Local development

```bash
npm ci
npm run dev          # Vite dev server on :5173
```

The SPA calls same-origin `/api`. On Cloudflare, `npm run preview` runs `wrangler dev` with a local D1 database (create it once with `npm run db:local`). On Vercel, run `vercel dev` so `/api/*` is served by the Node function.

Checks:

```bash
npm run typecheck    # tsc --noEmit
npm run check:api    # 60-check backend suite against an in-process Postgres (PGlite)
npm run build        # typecheck + production bundle
```

## Deploying on Vercel

1. Import this repository in Vercel. `vercel.json` supplies the build command (`npm run build`), the `dist` output, the SPA rewrite and the security/caching headers.
2. Add a Postgres database (Neon, Supabase or Vercel Postgres) and set **`DATABASE_URL`** in Project → Settings → Environment Variables. Use the pooled connection string. The API answers `503` until it is set.
3. Run `migrations/0002_postgres.sql` once against that database.
4. Deploy. `api/[...path].ts` serves `/api/*` on the Node runtime; static assets and SPA routes are served by the CDN.

Optional variables:

| Variable | Purpose |
| --- | --- |
| `ALLOWED_ORIGINS` | Comma-separated extra origins allowed to call the API (only needed when the site and API live on different sites). |
| `CROSS_SITE_COOKIES` | `1` issues session cookies as `SameSite=None; Secure` for cross-site hosting. |
| `VITE_API_BASE_URL` | Point the SPA at a remote API host; leave empty for same-origin `/api`. |

## Cloudflare alternative

`wrangler.jsonc` defines the Worker, the `dist` static assets and the D1 binding (`DB`). Deploy with `npm run deploy` after creating the D1 database and running `migrations/0001_init.sql`.
