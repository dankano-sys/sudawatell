# Sudatell — Mobile Phone Store

A mobile phone e-commerce storefront built with **Next.js 15** (fully static export) and **Supabase** (Postgres + Auth + Row Level Security + Edge Functions), deployed to **GitHub Pages** via GitHub Actions.

**Live site:** https://dankano-sys.github.io/sudawatell/

## Features

- Catalog of 21 products (flagship + mid-range phones, accessories)
- Cart (localStorage) and checkout with automatic stock decrement (`decrement_stock` RPC)
- Customer order confirmation + admin status-notification emails (Resend via an `order-emails` Edge Function)
- Floating WhatsApp chat widget
- Admin dashboard (orders, stock, low-stock alerts) protected by an `admins` table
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
cp .env.example .env.local   # fill in your Supabase URL + anon key
npm run dev
```

See `.env.example` for every environment variable and where to find it.

## Deployment

Pushing to `main` triggers `.github/workflows/deploy.yml`, which builds the static site and publishes it to GitHub Pages. One-time setup:

1. **Enable Pages**: repo **Settings → Pages → Source: GitHub Actions**.
2. **Repository variables** (Settings → Secrets and variables → Actions → Variables):
   | Variable | Purpose | Required? |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Connect the real backend | Optional (site runs in demo mode without it) |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | — " — | Optional |
   | `NEXT_PUBLIC_WHATSAPP_NUMBER` | Floating chat widget | Optional (defaults to `2348012345678`) |
3. **Repository secrets** — needed only for the order-email Edge Function deploy (that job skips silently when absent):
   `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `RESEND_API_KEY`, `ORDER_EMAILS_WEBHOOK_SECRET` and the optional `EMAIL_FROM`, `ADMIN_EMAIL`, `ADMIN_WHATSAPP`, `CALLMEBOT_APIKEY`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`.

Note: the first build downloads the 21 product photos from a temporary tarball and a follow-up job commits them into the repo (`chore: seed product images`), so all later builds are self-contained.

## Supabase setup (in order)

1. Run `supabase/schema.sql` in the Supabase SQL editor (idempotent — safe to re-run).
2. Deploy the Edge Function (happens automatically once the secrets above are set, or manually):
   ```bash
   supabase functions deploy order-emails --project-ref <your-project-ref>
   ```
3. Open `supabase/email-webhook.sql`, replace the two placeholders (`YOUR-PROJECT-REF`, `CHANGE-ME`), then run it. `ORDER_EMAILS_WEBHOOK_SECRET` must match the repo secret of the same name.
4. Create your store account on the site, then promote it (requires an existing auth user):
   ```sql
   insert into public.admins (user_id, email)
   select id, email from auth.users where email = 'you@example.com';
   ```

## Project structure

```
app/         pages (home, products, cart, checkout, account, admin, login)
components/  UI components (navbar, cart drawer, product cards, WhatsApp widget)
lib/         products data, Supabase client, types, base-path helper
public/      static assets incl. product images
supabase/    SQL: schema + email webhook trigger
.github/     deploy workflow
```
