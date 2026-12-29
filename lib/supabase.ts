import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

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
    client = createClient(supabaseUrl, supabaseAnonKey);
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

// ---------- Password reset helpers ----------

/** Sends a password reset email to the given address. Resolves when Supabase's
 * email-sending job has been queued.  Returns void (never throws on account-not-found
 * — Supabase's design: "If the user exists, reset instructions are sent" per Supabase
 * docs). */
export async function resetPasswordForEmail(email: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase is not configured");

  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) throw new Error(error.message);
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
