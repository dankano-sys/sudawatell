# Sudatell — Mobile Phone Store

A mobile phone e-commerce storefront built with **Next.js 15** (fully static export) and **Supabase** (Postgres + Auth + Row Level Security + Edge Functions), deployed to **GitHub Pages** via GitHub Actions.

**Live site:** https://dankano-sys.github.io/sudawatell/

## Features

- Catalog of 24 built-in products (14 flagship & mid-range phones, 4 pre-owned, 6 accessories) **plus anything the admin adds from the dashboard**
- Cart (localStorage) and checkout that saves orders to Supabase — contact & shipping details are remembered between orders
- Customer accounts (email + password), order history, order cancellation, self-service password reset
- Admin dashboard: **Orders** (status changes, detail view, delete), **Users** (edit details, reset passwords, grant admin), **Inventory** (rich product manager with photos, prices, homepage sections + stock levels), **Subscribers**
- Floating WhatsApp chat widget
- Order receipts, status emails and admin order alerts (Resend via the `order-emails` Edge Function, triggered directly by the site — idempotent)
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
3. Run `supabase/admin-setup.sql` — creates the `products` table (admin inventory), the `product-images` storage bucket, the registered-user management RPCs and the email log (idempotent).
4. **Authentication → URL Configuration**: set the Site URL to your live domain (e.g. `https://sudawatell.kanodrpc.workers.dev`) and add **both** domains to *Redirect URLs* (`https://sudawatell.kanodrpc.workers.dev/**` and `https://dankano-sys.github.io/sudawatell/**`). Without this, password-reset emails cannot redirect back to the site.
5. Create your store account on the site, then promote it to admin (requires an existing auth user):
   ```sql
   insert into public.admins (user_id, email)
   select id, email from auth.users where email = 'you@example.com';
   ```

## Order emails & admin alerts (optional but recommended)

The `order-emails` Edge Function sends the customer receipt, status updates and the admin "New order" email (plus optional WhatsApp alerts). The **site calls it directly** after checkout — no database webhook required — and an `email_log` table makes it idempotent, so enabling the webhook later never double-sends.

1. Get a free API key at [resend.com](https://resend.com) and verify a sender domain (or use `onboarding@resend.dev` for testing).
2. Deploy the function and set secrets (CLI or Supabase Dashboard → Edge Functions):
   ```bash
   supabase functions deploy order-emails --project-ref hvjxdjzulfkdlqqexhek
   supabase secrets set RESEND_API_KEY=re_xxx ADMIN_EMAIL=owner@yourshop.com \
     EMAIL_FROM="Sudatell <onboarding@resend.dev>" STORE_URL=https://sudawatell.kanodrpc.workers.dev
   ```
3. Place a test order — the admin email arrives within seconds (Supabase Dashboard → Edge Functions → Logs shows details).

## Admin dashboard

Sign in on the site, then open **/admin** — once your account is on the allow-list, an **Admin** link appears in the navbar. Tabs:

- **Orders** — detail view, status changes (customer gets an automatic status email), delete.
- **Users** — every registered account: edit name/phone/email, set a new password, promote to admin. Requires `supabase/admin-setup.sql`.
- **Inventory** — the product catalog: **Add product** with photos (uploaded to Supabase Storage), price/old price, badge, storage & color variants, specs, description, and where it appears (hero carousel, featured this week, deals, new arrivals, accessories, used phones). Products go live immediately and appear on the homepage, shop grid and search. Below it, stock levels for every product (built-in + dashboard) with low-stock alerts. Requires `supabase/admin-setup.sql`.
- **Subscribers** — newsletter list.

## Deployment

Pushing to `main` triggers `.github/workflows/deploy.yml`, which builds the static site and publishes it to GitHub Pages. One-time setup:

1. **Enable Pages**: repo **Settings → Pages → Source: GitHub Actions**.
2. **Repository variables** (Settings → Secrets and variables → Actions → Variables) — all optional, safe defaults are baked into the code:
   | Variable | Purpose |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Point at a different Supabase project |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | — " — |
   | `NEXT_PUBLIC_WHATSAPP_NUMBER` | Floating chat widget (defaults to `2348012345678`) |
   | `NEXT_PUBLIC_BASE_PATH` | Override the auto-computed `/sudatell` base path |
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
app/         pages (home, products, product detail, /item dynamic detail, cart, checkout, success, account, admin, login, reset-password)
components/  UI (navbar, cart drawer, product cards, WhatsApp widget, auth & cart contexts, admin users & inventory)
lib/         products catalog, product registry (dashboard products), Supabase client, customer-info prefill, types, base-path helper
public/      static assets incl. 20 product images
supabase/    SQL (schema, grants, admin-setup, email webhook) + functions/order-emails Edge Function
.github/     deploy workflow
AGENTS.md    context file for AI coding editors (Kilo Code, Antigravity, Cursor, …)
```

## Using AI coding agents

`AGENTS.md` gives coding agents everything they need to work in this repo safely (static-export constraints, env-var pitfalls, database model). Keep it up to date when the architecture changes.
