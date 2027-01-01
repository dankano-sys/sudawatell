import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { catalog } from "./products";

/**
 * Supabase backend for Sudatell.
 *
 * The browser talks to Supabase directly (no server needed — the site is a
 * static export hosted on GitHub Pages). Access is limited by Row Level
 * Security policies in supabase/schema.sql:
 *   - anyone can INSERT orders / order_items / subscribers
 *   - logged-in customers can read & cancel their own orders
 *   - admins (allow-listed in the `admins` table) get full control
 *
 * Configure with two public env vars (safe to expose, RLS protects the data):
 *   NEXT_PUBLIC_SUPABASE_URL
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY
 * Both fall back to this project's defaults (publishable key model) so the
 * site works with zero configuration.
 */
const SUPABASE_URL_DEFAULT = "https://hvjxdjzulfkdlqqexhek.supabase.co";
const SUPABASE_PUBLISHABLE_KEY_DEFAULT =
  "sb_publishable_1UvvWCTldfOmWuYTKYy3qA_4mVgA_fY";

// `||` (not `??`): CI sets these env vars to *empty strings* when the repo
// variables are unconfigured, and the defaults must win over "" as well.
const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || SUPABASE_URL_DEFAULT;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || SUPABASE_PUBLISHABLE_KEY_DEFAULT;

export const isSupabaseConfigured =
  supabaseUrl.startsWith("http") && supabaseAnonKey.length > 20;

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    // Sessions persist in localStorage so login survives page reloads.
    // PKCE is the recommended auth flow for password-reset / magic links:
    // the email link lands on /reset-password/ with a ?code= the client
    // exchanges automatically (detectSessionInUrl is on by default).
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { flowType: "pkce", persistSession: true, detectSessionInUrl: true },
    });
  }
  return client;
}

export type AuthUser = User;

export type NewOrderItem = {
  product_id: string;
  name: string;
  storage: string;
  color: string;
  qty: number;
  unit_price: number;
};

export type NewOrder = {
  order_code: string;
  user_id: string | null;
  customer_name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  payment_method: string;
  promo_code: string | null;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  items: NewOrderItem[];
};

/**
 * Persist an order (orders row + order_items rows).
 * Returns the row id stored in the orders table,
 * or null when Supabase is not configured (demo mode).
 * Throws when Supabase is configured but the insert fails.
 */
export async function saveOrder(order: NewOrder): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const { items, ...orderRow } = order;
  const { data, error } = await supabase
    .from("orders")
    .insert(orderRow)
    .select("id")
    .single();

  if (error) throw new Error(error.message);
  const orderId = data.id as string;

  const { error: itemsError } = await supabase.from("order_items").insert(
    items.map((item) => ({
      order_id: orderId,
      product_id: item.product_id,
      name: item.name,
      storage: item.storage,
      color: item.color,
      qty: item.qty,
      unit_price: item.unit_price,
    }))
  );

  if (itemsError) throw new Error(itemsError.message);
  return orderId;
}

/** Persist a newsletter subscription. Throws on failure. */
export async function saveSubscriber(email: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;

  const { error } = await supabase
    .from("subscribers")
    .upsert(
      { email, source: "footer" },
      { onConflict: "email", ignoreDuplicates: false }
    );

  if (error) throw new Error(error.message);
}

// ---------- Email notifications (order receipts + admin alerts) ----------

/**
 * Fire-and-forget call to the `order-emails` edge function.
 *
 * The function sends the customer receipt and the admin alert; it is
 * idempotent (email_log table), so this direct call and the optional
 * database webhook in supabase/email-webhook.sql never double-send.
 * Authenticated with the public anon key — no secrets in the browser.
 */
export async function notifyOrderEmail(
  type: "INSERT" | "UPDATE",
  record: Record<string, unknown>,
  oldRecord?: Record<string, unknown> | null
): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    await fetch(`${supabaseUrl}/functions/v1/order-emails`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
      },
      body: JSON.stringify({ type, record, old_record: oldRecord ?? null }),
    });
  } catch {
    // alerts are best-effort; never block the order flow
  }
}

// ---------- Auth helpers ----------

/** Email + password sign up. Returns the user, or null when unconfirmed. */
export async function signUp(
  email: string,
  password: string
): Promise<{ user: AuthUser | null; needsConfirmation: boolean }> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured");

  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw new Error(error.message);
  return { user: data.user, needsConfirmation: !data.session };
}

/** Email + password sign in. Returns the user. */
export async function signIn(
  email: string,
  password: string
): Promise<AuthUser> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured");

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw new Error(error.message);
  return data.user;
}

export async function signOut(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  await supabase.auth.signOut();
}

/** True when the current user is allow-listed in the `admins` table. */
export async function isAdminUser(userId: string): Promise<boolean> {
  const supabase = getSupabase();
  if (!supabase) return false;

  const { data } = await supabase
    .from("admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

// ---------- Admin: registered users (see admin_list_users in admin-setup.sql) ----------

export type AdminUserRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  email_confirmed: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  is_admin: boolean;
};

export async function adminListUsers(): Promise<AdminUserRow[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("admin_list_users");
  if (error) throw new Error(error.message);
  return (data as AdminUserRow[]) ?? [];
}

export type AdminUserUpdate = {
  userId: string;
  email?: string;
  fullName?: string;
  phone?: string;
  password?: string;
  isAdmin?: boolean;
};

/** Update a user's name / phone / email / password / admin flag. Throws on failure. */
export async function adminUpdateUser(u: AdminUserUpdate): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured");
  const { error } = await supabase.rpc("admin_update_user", {
    p_user_id: u.userId,
    p_email: u.email?.trim() ? u.email.trim() : null,
    p_full_name: u.fullName?.trim() ? u.fullName.trim() : null,
    p_phone: u.phone?.trim() ? u.phone.trim() : null,
    p_password: u.password && u.password.length >= 6 ? u.password : null,
    p_is_admin: u.isAdmin === undefined ? null : u.isAdmin,
  });
  if (error) throw new Error(error.message);
}

// ---------- Admin: product inventory (see products table in admin-setup.sql) ----------

export type DbProductPayload = {
  slug: string;
  name: string;
  brand: string;
  tagline: string;
  price: number;
  old_price: number | null;
  rating: number;
  reviews: number;
  stock: number;
  storages: string[];
  /** Omitted when empty — so saves keep working before the storage_prices
   *  migration has been run (only manual prices need the column). */
  storage_prices?: Record<string, number> | null;
  colors: { name: string; hex: string }[];
  images: string[];
  specs: Record<string, string> | null;
  description: string;
  highlights: string[];
  category: "phone" | "accessory";
  condition: "New" | "Used";
  grade: string | null;
  badge: string | null;
  sections: string[];
  featured: boolean;
  is_new: boolean;
  active: boolean;
};

export async function saveDbProduct(
  payload: DbProductPayload,
  dbId?: string
): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured");
  const query = dbId
    ? supabase.from("products").update(payload).eq("id", dbId)
    : supabase.from("products").insert(payload);
  const { error } = await query;
  if (error) throw new Error(error.message);
}

export async function deleteDbProduct(dbId: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured");
  const { error } = await supabase.from("products").delete().eq("id", dbId);
  if (error) throw new Error(error.message);
}

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "gif", "avif"]);

function safeFileName(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "jpg";
  const base = IMAGE_EXTENSIONS.has(ext) ? name.slice(0, name.length - ext.length - 1) : name;
  const clean = base.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "photo";
  const finalExt = IMAGE_EXTENSIONS.has(ext) ? ext : "jpg";
  return `${Date.now()}-${clean}.${finalExt}`;
}

/** Upload product photos to the public `product-images` bucket; returns URLs. */
export async function uploadProductImages(files: File[]): Promise<string[]> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured");
  const urls: string[] = [];
  for (const file of files) {
    const path = `products/${safeFileName(file.name)}`;
    const { error } = await supabase.storage
      .from("product-images")
      .upload(path, file, { cacheControl: "3600", upsert: false });
    if (error) throw new Error(error.message);
    const { data } = supabase.storage.from("product-images").getPublicUrl(path);
    urls.push(data.publicUrl);
  }
  return urls;
}

// ---------- Inventory (admin only, see product_stock in schema.sql) ----------

export type StockRow = {
  product_id: string;
  stock: number;
  low_stock_threshold: number;
};

export async function getStockRows(): Promise<StockRow[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("product_stock")
    .select("product_id, stock, low_stock_threshold");
  if (error) throw new Error(error.message);
  return (data as StockRow[]) ?? [];
}

/** Update stock / threshold for one product. Throws on failure. */
export async function saveStockRow(
  productId: string,
  stock: number,
  threshold: number
): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  const { error } = await supabase.from("product_stock").upsert(
    { product_id: productId, stock, low_stock_threshold: threshold },
    { onConflict: "product_id" }
  );
  if (error) throw new Error(error.message);
}

/**
 * One-click "track everything": inserts a stock row for every catalog product
 * that is not tracked yet, using the catalog's static stock as the starting
 * value. Already-tracked products (with order-adjusted numbers) are skipped.
 */
export async function syncStockFromCatalog(
  items: { product_id: string; stock: number }[]
): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  const { error } = await supabase
    .from("product_stock")
    .upsert(
      items.map((i) => ({ ...i, low_stock_threshold: 5 })),
      { onConflict: "product_id", ignoreDuplicates: true }
    );
  if (error) throw new Error(error.message);
}

// ---------- Catalog import (built-in 24 products → dashboard-managed) ----------

export type CatalogImportResult = { imported: number; skipped: number };

/**
 * Copies the built-in catalog (lib/products.ts) into the `products` table so
 * every phone and accessory becomes editable in the dashboard: price, photos,
 * sections, active flag and live stock.
 *
 * - Safe to re-run: products whose slug already exists are skipped.
 * - Stock: uses the order-adjusted product_stock row tracked for the built-in
 *   id when present, otherwise the catalog default.
 * - Tracking is re-keyed to the new product row (uuid) and the old static-id
 *   row is retired, so low-stock alerts keep working after the import.
 */
export async function importCatalogProducts(): Promise<CatalogImportResult> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured");

  const { data: existing, error } = await supabase.from("products").select("id, slug");
  if (error) throw new Error(`${error.message} — run supabase/admin-setup.sql first.`);
  const existingSlugs = new Set(
    ((existing as { slug: string }[] | null) ?? []).map((r) => r.slug)
  );

  const tracked = await getStockRows().catch(() => [] as StockRow[]);

  let imported = 0;
  let skipped = 0;
  for (const p of catalog) {
    if (existingSlugs.has(p.slug)) {
      skipped += 1;
      continue;
    }
    const row = tracked.find((t) => t.product_id === p.id);
    const sections = new Set<string>();
    if (p.sections?.includes("hero")) sections.add("hero");
    if (p.featured) sections.add("featured");
    if (p.isNew) sections.add("new");
    if (p.badge === "Deal" || p.oldPrice) sections.add("deal");
    if ((p.category ?? "phone") === "accessory") sections.add("accessories");
    if ((p.condition ?? "New") === "Used") sections.add("used");

    const payload: DbProductPayload = {
      slug: p.slug,
      name: p.name,
      brand: p.brand,
      tagline: p.tagline,
      price: p.price,
      old_price: p.oldPrice ?? null,
      rating: p.rating,
      reviews: p.reviews,
      stock: row ? row.stock : p.stock,
      storages: p.storage,
      colors: p.colors,
      images: (p.images && p.images.length > 0 ? p.images : [p.image]).filter(Boolean),
      specs: p.specs ?? null,
      description: p.description,
      highlights: p.highlights,
      category: p.category ?? "phone",
      condition: p.condition ?? "New",
      grade: p.grade ?? null,
      badge: p.badge ?? null,
      sections: Array.from(sections),
      featured: Boolean(p.featured),
      is_new: Boolean(p.isNew),
      active: true,
    };

    const { data, error: insErr } = await supabase
      .from("products")
      .insert(payload)
      .select("id")
      .single();
    if (insErr) throw new Error(`${insErr.message} (while importing ${p.name})`);
    const newId = (data as { id: string }).id;

    // Keep stock tracking aligned with the new row id.
    await supabase.from("product_stock").upsert(
      {
        product_id: newId,
        stock: payload.stock,
        low_stock_threshold: row?.low_stock_threshold ?? 5,
      },
      { onConflict: "product_id" }
    );
    if (row) await supabase.from("product_stock").delete().eq("product_id", p.id);

    imported += 1;
  }

  return { imported, skipped };
}
