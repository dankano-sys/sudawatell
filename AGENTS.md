# AGENTS.md

Context for AI coding agents (Kilo Code, Antigravity, Cursor, Windsurf, …) working in this repository.

## What this project is

Sudatell — a mobile phone e-commerce storefront. Next.js 15 App Router with a **fully static export** (`output: "export"`), hosted on GitHub Pages. Supabase (Postgres + Auth + RLS) is the backend, called directly from the browser. There is **no server runtime**.

## Commands

- `npm install` — install dependencies (Node 20; use npm — do not introduce other package managers)
- `npm run dev` — dev server on http://localhost:3000
- `npm run build` — type-checks and static-exports into `out/`
- `NEXT_PUBLIC_BASE_PATH=/sudawatell npm run build` — GitHub Pages project-site flavor

There is no test suite. Verify changes with `npm run build` (it type-checks) plus clicking through the dev server.

## Hard constraints — static export

- No API routes, server actions, middleware, ISR, or any server-only code. Everything ships as static HTML/JS.
- `app/products/[slug]/page.tsx` must keep its `generateStaticParams` (otherwise the build fails).
- Use the `asset()` helper from `lib/paths.ts` for every file under `public/` — it prefixes `NEXT_PUBLIC_BASE_PATH`, which is `/sudawatell` on Pages but empty in dev. Plain `<img>` tags are used throughout; stay consistent.
- Internal page links are plain `<Link href="/...">` (no basePath — Next handles it). Forms are client-side; auth goes through Supabase JS in the browser.

## Environment variables (all optional — safe defaults are baked in)

| Variable | Used by | Default |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `lib/supabase.ts` | this project's Supabase URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `lib/supabase.ts` | this project's publishable key |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | `components/whatsapp-chat.tsx` | `2348012345678` |
| `NEXT_PUBLIC_BASE_PATH` | `next.config.ts`, `lib/paths.ts` | empty (CI sets `/sudawatell`) |

**CI gotcha:** GitHub Actions exports unset repository variables as *empty strings*. That is why env fallbacks use `||` (not `??`) in `lib/supabase.ts` — an empty string must fall through to the default. Keep that pattern when touching env code.

## Supabase

- `supabase/schema.sql` — tables (`orders`, `order_items`, `subscribers`, `admins`, `product_stock`), RLS policies, `is_admin()`, `decrement_stock()`. Idempotent, safe to re-run.
- `supabase/grants.sql` — restores the standard table privileges for `anon` / `authenticated` / `service_role`. Required on projects where the API returns `permission denied for table …` (42501). Idempotent.
- `supabase/email-webhook.sql` — database webhook that calls the edge function on new orders (contains placeholders `YOUR-PROJECT-REF` / `CHANGE-ME`).
- `supabase/functions/order-emails/index.ts` — Deno Edge Function: customer confirmation email via Resend, admin alerts (email / WhatsApp / CallMebot), stock decrement via the `decrement_stock` RPC.

**Security model:** the anon/publishable key in `lib/supabase.ts` is public by design; Row Level Security is the security boundary. Guests can only INSERT orders/order_items/subscribers; customers read their own orders; admins (allow-list) get full access. Never put a service-role or secret key in client code.

## Data model

- Catalog: `lib/products.ts` — 24 products: `p1`–`p14` new phones, `u1`–`u4` pre-owned (reuse phone photos), `a1`–`a6` accessories. 20 image files in `public/images/products/`.
- Cart: React context in `components/cart-context.tsx`, persisted in localStorage.
- Auth: `components/auth-context.tsx` wraps the helpers in `lib/supabase.ts`; admin status comes from the `admins` allow-list via `is_admin()`.
- Checkout writes one `orders` row plus one `order_items` row per item, as anon for guests (RLS: insert-only).

## Deployment

`.github/workflows/deploy.yml` on push to `main`: builds with `NEXT_PUBLIC_BASE_PATH=/sudawatell`, publishes `out/` to GitHub Pages. `package-lock.json` must stay in the repository (`actions/setup-node` with `cache: npm` requires it) and must remain a **full** npm lockfile — `npm ci` consumers such as Cloudflare Pages need the complete dependency tree; never replace it with a root-only skeleton. The `email_function` job skips silently unless its secrets are configured.

Cloudflare (optional second host): `wrangler.jsonc` in the repo root deploys `out/` as Workers static assets. On Workers Builds use build command `npm run build` — never `npx opennextjs-cloudflare build`, which is for server-rendered Next apps and fails on a static export — with deploy command `npx wrangler deploy` and `NODE_VERSION=22`. On legacy Cloudflare Pages use framework preset **None**, output directory `out`, `NODE_VERSION=22`. No `NEXT_PUBLIC_BASE_PATH` either way (Cloudflare serves from the domain root). The `name` in `wrangler.jsonc` must match the Worker name in the dashboard.

## Conventions

- Tailwind CSS v4 through `@tailwindcss/postcss`; design tokens live in `app/globals.css` (`border-line`, `bg-card`, `text-muted`, `text-accent`, `btn-primary`, …). Use them instead of raw colors.
- TypeScript strict mode; small focused client components; no component library.
