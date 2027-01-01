"use client";

import { useSyncExternalStore } from "react";
import { Product } from "./types";
import { catalog, getProduct, getProductById } from "./products";
import { getSupabase, isSupabaseConfigured } from "./supabase";

/**
 * Client-side product registry.
 *
 * The site ships with a built-in catalog (lib/products.ts) so every product
 * page is statically exportable. Admins can add more products from the
 * dashboard (Supabase `products` table) — those are fetched here at runtime
 * and merged into every list: homepage sections, shop grids, cart, checkout.
 *
 * Static (built-in) product pages live at /products/<slug>/;
 * dashboard products are rendered by the client at /item/?slug=<slug>.
 */

export const SECTION_IDS = [
  { id: "hero", label: "Hero carousel (homepage top)" },
  { id: "featured", label: "Featured this week" },
  { id: "deal", label: "Deals" },
  { id: "new", label: "New arrivals" },
  { id: "accessories", label: "Accessories" },
  { id: "used", label: "Used phones" },
] as const;

type DbProductRow = {
  id: string;
  slug: string;
  name: string;
  brand: string;
  tagline: string | null;
  price: number | string;
  old_price: number | string | null;
  rating: number | string;
  reviews: number;
  stock: number;
  storages: string[] | null;
  /** Optional — absent until the storage_prices migration has been run. */
  storage_prices?: Record<string, number> | null;
  colors: { name: string; hex: string }[] | null;
  images: string[] | null;
  specs: Product["specs"] | null;
  description: string | null;
  highlights: string[] | null;
  category: string;
  condition: string;
  grade: string | null;
  badge: string | null;
  sections: string[] | null;
  featured: boolean;
  is_new: boolean;
  active: boolean;
};

function rowToProduct(r: DbProductRow): Product {
  const images = Array.isArray(r.images) ? r.images.filter(Boolean) : [];
  const sections = Array.isArray(r.sections) ? r.sections : [];
  const colors =
    Array.isArray(r.colors) && r.colors.length > 0 ? r.colors : [{ name: "Black", hex: "#2c2c2e" }];
  return {
    id: r.id,
    dbId: r.id,
    slug: r.slug,
    brand: r.brand || "Sudatell",
    name: r.name,
    tagline: r.tagline || "",
    price: Number(r.price) || 0,
    oldPrice: r.old_price != null && Number(r.old_price) > 0 ? Number(r.old_price) : undefined,
    badge: (r.badge as Product["badge"]) ?? undefined,
    rating: Number(r.rating) || 4.5,
    reviews: Number(r.reviews) || 0,
    stock: Number(r.stock) || 0,
    storage: Array.isArray(r.storages) && r.storages.length > 0 ? r.storages : ["One size"],
    storagePrices:
      r.storage_prices && typeof r.storage_prices === "object" && !Array.isArray(r.storage_prices)
        ? r.storage_prices
        : undefined,
    colors,
    image: images[0] ?? "",
    images: images.length > 0 ? images : undefined,
    specs: r.specs ?? undefined,
    description: r.description || "",
    highlights: Array.isArray(r.highlights) ? r.highlights : [],
    featured: r.featured || sections.includes("featured"),
    isNew: r.is_new || sections.includes("new"),
    category: (r.category as Product["category"]) ?? "phone",
    condition: (r.condition as Product["condition"]) ?? "New",
    grade: (r.grade as Product["grade"]) ?? undefined,
    sections,
    source: "db",
    active: r.active,
  };
}

// ---------- tiny external store ----------

let dbProducts: Product[] = [];
const EMPTY: Product[] = [];
const listeners = new Set<() => void>();
let version = 0;
let loadPromise: Promise<void> | null = null;
let loadedOnce = false;

function emit() {
  version += 1;
  listeners.forEach((l) => l());
}

const PRODUCT_COLS =
  "id, slug, name, brand, tagline, price, old_price, rating, reviews, stock, storages, storage_prices, colors, images, specs, description, highlights, category, condition, grade, badge, sections, featured, is_new, active";
const PRODUCT_COLS_BASE = PRODUCT_COLS.replace(" storage_prices,", "");

async function load(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) {
    loadedOnce = true;
    return;
  }
  const first = await supabase
    .from("products")
    .select(PRODUCT_COLS)
    .order("created_at", { ascending: false });
  let data = (first.data as unknown as DbProductRow[] | null) ?? null;
  let error: { message: string } | null = first.error;
  if (error && /storage_prices/i.test(error.message)) {
    // storage_prices migration not run yet — load without it (automatic
    // storage pricing applies) instead of losing the dashboard products.
    const retry = await supabase
      .from("products")
      .select(PRODUCT_COLS_BASE)
      .order("created_at", { ascending: false });
    data = (retry.data as unknown as DbProductRow[] | null) ?? null;
    error = retry.error;
  }
  if (error) {
    // Table missing (admin-setup.sql not run yet) — stay on the static catalog.
    console.warn("product registry: could not load products:", error.message);
    loadedOnce = true;
    return;
  }
  dbProducts = (data ?? []).map(rowToProduct);
  loadedOnce = true;
  emit();
}

/** Start loading once per browser session; re-fetch when a page mounts. */
function ensureLoaded(): void {
  if (!isSupabaseConfigured) {
    loadedOnce = true;
    return;
  }
  if (!loadPromise) {
    loadPromise = load();
  }
}

export function refreshDbProducts(): Promise<void> {
  loadPromise = load();
  return loadPromise;
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  ensureLoaded();
  return () => listeners.delete(cb);
}

/** Reactive list of dashboard-managed products (updates when admin edits). */
export function useDbProducts(): Product[] {
  return useSyncExternalStore(
    subscribe,
    () => dbProducts,
    () => EMPTY
  );
}

/** Version counter — include it in useMemo deps so cart totals recompute. */
export function useRegistryVersion(): number {
  return useSyncExternalStore(
    subscribe,
    () => version,
    () => 0
  );
}

export function isRegistryLoaded(): boolean {
  return loadedOnce;
}

// ---------- lookups (DB first, static catalog fallback) ----------

export function resolveProductById(id: string): Product | undefined {
  return (
    dbProducts.find((p) => p.id === id) ??
    dbProducts.find((p) => p.slug === id) ??
    getProductById(id)
  );
}

export function resolveProductBySlug(slug: string): Product | undefined {
  return (
    dbProducts.find((p) => p.slug === slug && p.active !== false) ?? getProduct(slug)
  );
}

/** All buyable products: dashboard products first, then the built-in catalog.
 *  A product imported into the dashboard (same slug) hides its static twin. */
export function allRegistryProducts(): Product[] {
  return dedupeDbFirst([...dbProducts.filter((p) => p.active !== false), ...catalog]);
}

/** Merge with dashboard-first priority: later entries whose slug is already
 *  present are dropped, so an imported catalog product never appears twice. */
export function dedupeDbFirst(items: Product[]): Product[] {
  const seen = new Set<string>();
  const out: Product[] = [];
  for (const p of items) {
    if (seen.has(p.slug)) continue;
    seen.add(p.slug);
    out.push(p);
  }
  return out;
}

/** Slugs currently managed in the dashboard (static twins are skipped). */
export function dbSlugSet(): Set<string> {
  return new Set(dbProducts.map((p) => p.slug));
}

export function dbSectionProducts(section: string): Product[] {
  // Sections are explicit tags set in the admin inventory. The hero carousel
  // rotates ONLY phones tagged "hero" — a "featured" tag no longer leaks a
  // product into the hero (toggle "Hero carousel (homepage top)" instead).
  return dbProducts.filter((p) => {
    if (p.active === false || !Array.isArray(p.sections)) return false;
    return p.sections.includes(section);
  });
}

/** Dashboard products only (for the admin inventory list). */
export function dbProductList(): Product[] {
  return dbProducts;
}

/** URL for a product card/detail link, static or dashboard-managed. */
export function productHref(product: Product): string {
  if (product.source === "db") {
    return `/item/?slug=${encodeURIComponent(product.slug)}`;
  }
  return `/products/${product.slug}`;
}
