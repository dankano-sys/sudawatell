# Sudatell — Mobile Phone Store

A mobile phone e-commerce storefront built with **Next.js 15** (fully static export) and **Supabase** (Postgres + Auth + Row Level Security + Edge Functions), deployed to **GitHub Pages** via GitHub Actions.

**Live site:** https://dankano-sys.github.io/sudawatell/

## Features

- Catalog of 24 products (14 flagship & mid-range phones, 4 pre-owned, 6 accessories)
- Cart (localStorage) and checkout that saves orders to Supabase
- Customer accounts (email + password), order history, order cancellation
- Admin dashboard (orders, subscribers, inventory) protected by an `admins` allow-list
- Floating WhatsApp chat widget
- Optional: order-confirmation emails, stock decrement and admin alerts (Resend via the `order-emails` Edge Function)
- Row Level Security: customers see only their own orders; admins see everything

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (static `output: export`), React 19, Tailwind CSS 4 |
| Backend | Supabase (Postgres, Auth, RLS, Edge Functions) |
| Email | Resend |
| Hosting | GitHub Pages (GitHub Actions workflow) |

## Local development

```bash
npm install
npm run dev        # http://localhost:3000
```

No environment setup is required — the Supabase URL and publishable key are baked into `lib/supabase.ts` as safe public defaults (Row Level Security protects the data). To point the site at a different backend or WhatsApp number, copy `.env.example` to `.env.local` and fill in what you need.

## Production build

```bash
npm run build                                    # static export into out/ (root-relative)
NEXT_PUBLIC_BASE_PATH=/sudawatell npm run build  # GitHub Pages project-site flavor
```

## Supabase setup (in order)

1. Run `supabase/schema.sql` in the SQL Editor (idempotent — safe to re-run).
2. Run `supabase/grants.sql` (idempotent). **Important:** some Supabase projects are missing the default table privileges, which makes every API call fail with `permission denied for table …` (42501). This script restores them — RLS still protects the rows.
3. (Optional, order emails) Deploy the Edge Function once repository secrets are configured, or manually:
   ```bash
   supabase functions deploy order-emails --project-ref <your-project-ref>
   ```
4. (Optional, order emails) Open `supabase/email-webhook.sql`, replace the two placeholders (`YOUR-PROJECT-REF`, `CHANGE-ME`), then run it.
5. Create your store account on the site, then promote it to admin (requires an existing auth user):
   ```sql
   insert into public.admins (user_id, email)
   select id, email from auth.users where email = 'you@example.com';
   ```

## Admin dashboard

Sign in on the site, then open **/admin** — once your account is on the allow-list, an **Admin** link appears in the navbar. Tabs: **Orders** (detail view, status changes, delete), **Subscribers**, **Inventory** (stock levels + low-stock thresholds).

## Deployment

Pushing to `main` triggers `.github/workflows/deploy.yml`, which builds the static site and publishes it to GitHub Pages. One-time setup:

1. **Enable Pages**: repo **Settings → Pages → Source: GitHub Actions**.
2. **Repository variables** (Settings → Secrets and variables → Actions → Variables) — all optional, safe defaults are baked into the code:
   | Variable | Purpose |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Point at a different Supabase project |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | — " — |
   | `NEXT_PUBLIC_WHATSAPP_NUMBER` | Floating chat widget (defaults to `2348012345678`) |
   | `NEXT_PUBLIC_BASE_PATH` | Override the auto-computed `/sudawatell` base path |
3. **Repository secrets** — needed only for the order-email Edge Function deploy (that job skips silently when absent):
   `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `RESEND_API_KEY`, `ORDER_EMAILS_WEBHOOK_SECRET` and the optional `EMAIL_FROM`, `ADMIN_EMAIL`, `ADMIN_WHATSAPP`, `CALLMEBOT_APIKEY`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`.

Keep `package-lock.json` in the repository — the workflow's `actions/setup-node` npm cache requires it. The product photos (20 files under `public/images/products/`) are committed; the workflow's bootstrap download step is a no-op and can be ignored.

### Deploying to Cloudflare (optional mirror)

The site is a pure static export — no server runtime — so on Cloudflare it must be deployed as **static assets**, never with a Next.js server adapter. `wrangler.jsonc` in the repo root tells Wrangler to upload the `out/` directory as static assets (with `404.html` as the not-found fallback).

**Workers Builds (Git-connected Worker — Cloudflare's recommended flow):**

- **Build command:** `npm run build` — do **not** use `npx opennextjs-cloudflare build`; that adapter is for server-rendered apps and always fails on a static export.
- **Deploy command:** `npx wrangler deploy` (uses `wrangler.jsonc`).
- The `name` field in `wrangler.jsonc` must match the Worker name in the dashboard (default: the repository name).
- **Environment variable:** `NODE_VERSION` = `22` (Next.js 15.5 requires Node ≥ 20.9; the Supabase packages require ≥ 22).

**Cloudflare Pages (legacy alternative, still available):**

- **Framework preset:** `None` — do **not** pick Next.js; that preset runs the same OpenNext adapter and fails on a static export.
- **Build command:** `npm run build` — **Build output directory:** `out` — `NODE_VERSION` = `22`.

Either way, leave `NEXT_PUBLIC_BASE_PATH` unset — Cloudflare serves the site from the domain root. `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `NEXT_PUBLIC_WHATSAPP_NUMBER` work exactly as in the table above (all optional).

GitHub Pages and Cloudflare can stay deployed side by side — every push to `main` updates both.

## Project structure

```
app/         pages (home, products, product detail, cart, checkout, success, account, admin, login)
components/  UI (navbar, cart drawer, product cards, WhatsApp widget, auth & cart contexts)
lib/         products catalog, Supabase client, types, base-path helper
public/      static assets incl. 20 product images
supabase/    SQL (schema, grants, email webhook) + functions/order-emails Edge Function
.github/     deploy workflow
AGENTS.md    context file for AI coding editors (Kilo Code, Antigravity, Cursor, …)
wrangler.jsonc  Cloudflare Workers static-asset deploy config
```

## Using AI coding agents

`AGENTS.md` gives coding agents everything they need to work in this repo safely (static-export constraints, env-var pitfalls, database model). Keep it up to date when the architecture changes.
