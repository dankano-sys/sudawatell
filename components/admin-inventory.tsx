"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getSupabase,
  getStockRows,
  saveStockRow,
  syncStockFromCatalog,
  importCatalogProducts,
  saveDbProduct,
  deleteDbProduct,
  uploadProductImages,
  type StockRow,
  type DbProductPayload,
  type CatalogImportResult,
} from "@/lib/supabase";
import {
  useDbProducts,
  refreshDbProducts,
  dbSlugSet,
  SECTION_IDS,
} from "@/lib/product-store";
import { catalog, formatPrice } from "@/lib/products";
import type { Product } from "@/lib/types";
import { LoadingBlock } from "@/components/order-ui";

const BADGES = ["", "New", "Deal", "Flagship", "Used"] as const;

type Draft = {
  dbId?: string;
  name: string;
  brand: string;
  tagline: string;
  price: string;
  oldPrice: string;
  category: "phone" | "accessory";
  condition: "New" | "Used";
  grade: "" | "Excellent" | "Good";
  badge: (typeof BADGES)[number];
  rating: string;
  reviews: string;
  stock: string;
  storages: string;
  /** Raw input value per storage label ("" = automatic pricing). */
  storagePrices: Record<string, string>;
  colors: { name: string; hex: string }[];
  images: string[];
  description: string;
  highlights: string;
  specs: { display: string; chip: string; camera: string; battery: string; os: string; weight: string };
  sections: string[];
  active: boolean;
};

function emptyDraft(): Draft {
  return {
    name: "",
    brand: "",
    tagline: "",
    price: "",
    oldPrice: "",
    category: "phone",
    condition: "New",
    grade: "",
    badge: "",
    rating: "4.7",
    reviews: "0",
    stock: "10",
    storages: "128GB, 256GB",
    storagePrices: {},
    colors: [{ name: "Black", hex: "#2c2c2e" }],
    images: [],
    description: "",
    highlights: "",
    specs: { display: "", chip: "", camera: "", battery: "", os: "", weight: "" },
    sections: [],
    active: true,
  };
}

function productToDraft(p: Product): Draft {
  return {
    dbId: p.dbId,
    name: p.name,
    brand: p.brand,
    tagline: p.tagline,
    price: String(p.price),
    oldPrice: p.oldPrice ? String(p.oldPrice) : "",
    category: p.category ?? "phone",
    condition: p.condition ?? "New",
    grade: p.grade ?? "",
    badge: p.badge ?? "",
    rating: String(p.rating),
    reviews: String(p.reviews),
    stock: String(p.stock),
    storages: p.storage.join(", "),
    storagePrices: Object.fromEntries(
      Object.entries(p.storagePrices ?? {}).map(([k, v]) => [k, String(v)])
    ),
    colors: p.colors.map((c) => ({ ...c })),
    images: p.images && p.images.length > 0 ? [...p.images] : p.image ? [p.image] : [],
    description: p.description,
    highlights: p.highlights.join("\n"),
    specs: {
      display: p.specs?.display ?? "",
      chip: p.specs?.chip ?? "",
      camera: p.specs?.camera ?? "",
      battery: p.specs?.battery ?? "",
      os: p.specs?.os ?? "",
      weight: p.specs?.weight ?? "",
    },
    sections: p.sections ?? [],
    active: p.active !== false,
  };
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "item"
  );
}

const inputCls =
  "mt-1.5 w-full rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none";
const labelCls = "block";
const labelTxt = "text-xs font-medium text-muted";

export default function AdminInventory() {
  const dbProducts = useDbProducts();
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);

  // ---- stock tracker state (static catalog + dashboard products) ----
  const [stockRows, setStockRows] = useState<StockRow[] | null>(null);
  const [stockDrafts, setStockDrafts] = useState<Record<string, { stock: number; threshold: number }>>({});
  const [syncing, setSyncing] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tabError, setTabError] = useState<string | null>(null);

  // ---- one-click catalog import (built-in 24 products → dashboard rows) ----
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<CatalogImportResult | null>(null);

  const loadStock = useCallback(async () => {
    try {
      const rows = await getStockRows();
      setStockRows(rows);
      setStockDrafts((prev) => {
        const next: Record<string, { stock: number; threshold: number }> = {};
        for (const p of [...catalog, ...dbProducts]) {
          const row = rows.find((r) => r.product_id === p.id);
          next[p.id] = prev[p.id] ?? {
            stock: row ? row.stock : p.stock,
            threshold: row ? row.low_stock_threshold : 5,
          };
        }
        return next;
      });
    } catch (err) {
      setTabError(err instanceof Error ? err.message : "Failed to load inventory.");
    }
  }, [dbProducts]);

  useEffect(() => {
    void loadStock();
  }, [loadStock]);

  const stockMap = useMemo(
    () => new Map((stockRows ?? []).map((r) => [r.product_id, r])),
    [stockRows]
  );

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  function openAdd() {
    setDraft(emptyDraft());
    setError(null);
    setShowForm(true);
  }

  function openEdit(p: Product) {
    setDraft(productToDraft(p));
    setError(null);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function onImagesChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const urls = await uploadProductImages(files);
      setDraft((d) => ({ ...d, images: [...d.images, ...urls] }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function saveProduct(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const name = draft.name.trim();
    const price = Number(draft.price);
    if (!name) return void setError("Product name is required.");
    if (!price || price <= 0) return void setError("Enter a valid price in naira.");
    if (draft.images.length === 0) return void setError("Upload at least one product photo.");

    const storages = draft.storages
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    // Manual per-storage prices (blank = automatic storage-size pricing).
    const storagePrices: Record<string, number> = {};
    for (const s of storages) {
      const raw = draft.storagePrices[s]?.trim();
      if (!raw) continue;
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) storagePrices[s] = Math.round(n);
    }
    const colors = draft.colors
      .filter((c) => c.name.trim())
      .map((c) => ({ name: c.name.trim(), hex: c.hex || "#2c2c2e" }));
    const hasSpecs = Object.values(draft.specs).some((v) => v.trim());

    const payload: DbProductPayload = {
      slug: slugify(name),
      name,
      brand: draft.brand.trim() || "Sudatell",
      tagline: draft.tagline.trim(),
      price,
      old_price: draft.oldPrice ? Number(draft.oldPrice) || null : null,
      rating: Number(draft.rating) || 4.5,
      reviews: Math.max(0, Math.floor(Number(draft.reviews) || 0)),
      stock: Math.max(0, Math.floor(Number(draft.stock) || 0)),
      storages: storages.length > 0 ? storages : ["One size"],
      // undefined (not null) → omitted from the request, so product saves keep
      // working even before the storage_prices migration has been run.
      storage_prices: Object.keys(storagePrices).length > 0 ? storagePrices : undefined,
      colors: colors.length > 0 ? colors : [{ name: "Black", hex: "#2c2c2e" }],
      images: draft.images,
      specs: hasSpecs ? { ...draft.specs } : null,
      description: draft.description.trim(),
      highlights: draft.highlights
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      category: draft.category,
      condition: draft.condition,
      grade: draft.grade || null,
      badge: draft.badge || null,
      sections: draft.sections,
      featured: draft.sections.includes("featured"),
      is_new: draft.sections.includes("new"),
      active: draft.active,
    };

    setSaving(true);
    try {
      try {
        await saveDbProduct(payload, draft.dbId);
      } catch (err) {
        // Duplicate slug → retry once with a short suffix.
        const msg = err instanceof Error ? err.message : "";
        if (/duplicate|unique/i.test(msg) && !draft.dbId) {
          await saveDbProduct(
            { ...payload, slug: `${payload.slug}-${Math.random().toString(36).slice(2, 6)}` },
            undefined
          );
        } else {
          throw err;
        }
      }
      await refreshDbProducts();
      setShowForm(false);
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 2500);
    } catch (err) {
      setError(
        err instanceof Error
          ? /storage_prices/i.test(err.message)
            ? `${err.message} — run supabase/admin-setup.sql in the Supabase SQL editor first (it adds the storage_prices column).`
            : `${err.message} — if this says "relation products does not exist", run supabase/admin-setup.sql first.`
          : "Failed to save the product."
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeProduct(p: Product) {
    if (!confirm(`Delete "${p.name}" from the store? This cannot be undone.`)) return;
    setBusyId(p.dbId ?? p.id);
    try {
      await deleteDbProduct(p.dbId ?? p.id);
      await refreshDbProducts();
    } catch (err) {
      setTabError(err instanceof Error ? err.message : "Failed to delete product.");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleActive(p: Product) {
    const next = p.active === false;
    setBusyId(p.dbId ?? p.id);
    try {
      await saveDbProduct({ ...payloadFromProduct(p), active: next }, p.dbId);
      await refreshDbProducts();
    } catch (err) {
      setTabError(err instanceof Error ? err.message : "Failed to update product.");
    } finally {
      setBusyId(null);
    }
  }

  function payloadFromProduct(p: Product): DbProductPayload {
    return {
      slug: p.slug,
      name: p.name,
      brand: p.brand,
      tagline: p.tagline,
      price: p.price,
      old_price: p.oldPrice ?? null,
      rating: p.rating,
      reviews: p.reviews,
      stock: p.stock,
      storages: p.storage,
      storage_prices:
        p.storagePrices && Object.keys(p.storagePrices).length > 0 ? p.storagePrices : undefined,
      colors: p.colors,
      images: p.images ?? (p.image ? [p.image] : []),
      specs: p.specs ?? null,
      description: p.description,
      highlights: p.highlights,
      category: p.category ?? "phone",
      condition: p.condition ?? "New",
      grade: p.grade ?? null,
      badge: p.badge ?? null,
      sections: p.sections ?? [],
      featured: Boolean(p.featured),
      is_new: Boolean(p.isNew),
      active: p.active !== false,
    };
  }

  async function saveStock(productId: string) {
    const row = stockDrafts[productId];
    if (!row) return;
    setBusyId(productId);
    setTabError(null);
    try {
      await saveStockRow(productId, Math.max(0, Math.floor(row.stock)), Math.max(0, Math.floor(row.threshold)));
      await loadStock();
      setSavedId(productId);
      setTimeout(() => setSavedId((id) => (id === productId ? null : id)), 1500);
    } catch {
      setTabError("Failed to save stock.");
    } finally {
      setBusyId(null);
    }
  }

  async function syncCatalog() {
    setSyncing(true);
    setTabError(null);
    try {
      await syncStockFromCatalog([
        ...catalog.map((p) => ({ product_id: p.id, stock: p.stock })),
        ...dbProducts.map((p) => ({ product_id: p.id, stock: p.stock })),
      ]);
      await loadStock();
    } catch {
      setTabError("Failed to sync inventory from catalog.");
    } finally {
      setSyncing(false);
    }
  }

  const trackedProducts = useMemo(() => {
    const slugs = dbSlugSet();
    return [...dbProducts, ...catalog.filter((p) => !slugs.has(p.slug))];
  }, [dbProducts]);

  async function importCatalog() {
    if (
      !confirm(
        "Import all built-in catalog products (24) into the dashboard?\n\n" +
          "They become fully editable here: price, photos, sections and live stock. " +
          "Products already in the dashboard are skipped."
      )
    )
      return;
    setImporting(true);
    setImportResult(null);
    setTabError(null);
    try {
      const res = await importCatalogProducts();
      setImportResult(res);
      await refreshDbProducts();
      await loadStock();
    } catch (err) {
      setTabError(
        err instanceof Error
          ? `${err.message} — if this mentions a missing table or policy, run supabase/admin-setup.sql and supabase/inventory-sync.sql in the Supabase SQL editor.`
          : "Import failed."
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="mt-2 space-y-10">
      {/* ================= PRODUCT MANAGER ================= */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Product catalog</h2>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
              Add new phones and accessories with photos, prices and where they appear — hero
              carousel, featured this week, deals, new arrivals, accessories or used phones.
              Changes go live on the site immediately. Only phones tagged <span className="text-accent">Hero carousel</span> appear in the homepage hero carousel.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {savedFlash && (
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold text-emerald-300">
                Saved ✓
              </span>
            )}
            {importResult && (
              <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold text-emerald-300">
                Imported {importResult.imported} · skipped {importResult.skipped} (already in dashboard)
              </span>
            )}
            <button
              onClick={importCatalog}
              disabled={importing}
              className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-soft transition hover:border-line-2 disabled:opacity-60"
            >
              {importing ? "Importing…" : "Import built-in catalog"}
            </button>
            <button
              onClick={openAdd}
              className="btn-primary rounded-full px-6 py-2.5 text-sm font-semibold"
            >
              + Add product
            </button>
          </div>
        </div>

        {error && showForm && (
          <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}

        {showForm && (
          <ProductForm
            draft={draft}
            set={set}
            uploading={uploading}
            onImagesChosen={onImagesChosen}
            onCancel={() => setShowForm(false)}
            onSubmit={saveProduct}
            saving={saving}
          />
        )}

        {/* dashboard product list */}
        <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-card">
          {dbProducts.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-muted">
              No dashboard products yet — everything on the site is the built-in catalog. Click
              “Import built-in catalog” to make all 24 products editable (prices, photos, stock),
              or “Add product” to create a brand-new one.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
                    <th className="px-5 py-3 font-medium">Product</th>
                    <th className="px-5 py-3 font-medium">Price</th>
                    <th className="px-5 py-3 font-medium">Stock</th>
                    <th className="px-5 py-3 font-medium">Sections</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {dbProducts.map((p) => (
                    <tr key={p.id} className="border-b border-line/60 last:border-0">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={p.image}
                            alt={p.name}
                            className="h-11 w-11 rounded-lg border border-line object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-soft">{p.name}</p>
                            <p className="text-xs text-muted">{p.brand}</p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-semibold">
                        {formatPrice(p.price)}
                        {p.oldPrice ? (
                          <span className="ml-2 text-xs text-muted line-through">
                            {formatPrice(p.oldPrice)}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3 text-muted">{p.stock}</td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap gap-1">
                          {(() => {
                            // Show exactly what is tagged — the hero only
                            // rotates phones explicitly tagged "hero".
                            const shown = p.sections ?? [];
                            if (shown.length === 0) {
                              return <span className="text-xs text-muted">Shop only</span>;
                            }
                            return shown.map((s) => (
                              <span
                                key={s}
                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  s === "hero"
                                    ? "bg-mint/10 text-mint"
                                    : "bg-accent/10 text-accent"
                                }`}
                              >
                                {s}
                              </span>
                            ));
                          })()}
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        {p.active === false ? (
                          <span className="rounded-full border border-amber-400/40 px-2.5 py-1 text-xs text-amber-300">
                            Hidden
                          </span>
                        ) : (
                          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                            Live
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => void toggleActive(p)}
                            disabled={busyId === p.dbId}
                            className="rounded-full border border-line px-3.5 py-1.5 text-xs font-semibold transition hover:border-accent/60 hover:text-accent disabled:opacity-50"
                          >
                            {p.active === false ? "Publish" : "Hide"}
                          </button>
                          <button
                            onClick={() => openEdit(p)}
                            className="rounded-full border border-line px-3.5 py-1.5 text-xs font-semibold transition hover:border-accent/60 hover:text-accent"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => void removeProduct(p)}
                            disabled={busyId === p.dbId}
                            className="rounded-full border border-red-500/40 px-3.5 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* ================= STOCK TRACKER ================= */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Stock levels</h2>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">
              Stock decreases automatically with every order — for built-in and dashboard products
              alike. When a product reaches its threshold you get a low-stock warning in your order
              alert email.
            </p>
          </div>
          <button
            onClick={() => void syncCatalog()}
            disabled={syncing}
            className="rounded-full border border-line px-5 py-2 text-sm font-semibold transition hover:border-accent/60 disabled:opacity-50"
          >
            {syncing ? "Syncing…" : "Track all products"}
          </button>
        </div>

        {tabError && (
          <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {tabError}
          </p>
        )}

        {stockRows === null ? (
          <div className="mt-4">
            <LoadingBlock />
          </div>
        ) : (
          <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
                    <th className="px-5 py-3 font-medium">Product</th>
                    <th className="px-5 py-3 font-medium">Stock</th>
                    <th className="px-5 py-3 font-medium">Alert at</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {trackedProducts.map((p) => {
                    const row = stockMap.get(p.id);
                    const rowDraft = stockDrafts[p.id] ?? { stock: p.stock, threshold: 5 };
                    const low = !!row && row.stock <= row.low_stock_threshold;
                    const dirty =
                      !row ||
                      rowDraft.stock !== row.stock ||
                      rowDraft.threshold !== row.low_stock_threshold;
                    return (
                      <tr key={p.id} className="border-b border-line/60 last:border-0">
                        <td className="px-5 py-3">
                          <p className="font-medium text-soft">{p.name}</p>
                          <p className="text-xs text-muted">
                            {p.brand}
                            {p.source === "db" ? " · dashboard product" : ` · catalog default ${p.stock}`}
                          </p>
                        </td>
                        <td className="px-5 py-3">
                          <input
                            type="number"
                            min={0}
                            value={rowDraft.stock}
                            onChange={(e) =>
                              setStockDrafts((d) => ({
                                ...d,
                                [p.id]: { ...d[p.id], stock: Number(e.target.value) },
                              }))
                            }
                            aria-label={`Stock for ${p.name}`}
                            className="w-20 rounded-lg border border-line bg-white/[0.04] px-3 py-1.5 text-sm focus:border-accent/60 focus:outline-none"
                          />
                        </td>
                        <td className="px-5 py-3">
                          <input
                            type="number"
                            min={0}
                            value={rowDraft.threshold}
                            onChange={(e) =>
                              setStockDrafts((d) => ({
                                ...d,
                                [p.id]: { ...d[p.id], threshold: Number(e.target.value) },
                              }))
                            }
                            aria-label={`Low-stock threshold for ${p.name}`}
                            className="w-20 rounded-lg border border-line bg-white/[0.04] px-3 py-1.5 text-sm focus:border-accent/60 focus:outline-none"
                          />
                        </td>
                        <td className="px-5 py-3">
                          {!row ? (
                            <span className="rounded-full border border-line px-2.5 py-1 text-xs text-muted">Not tracked</span>
                          ) : low ? (
                            <span className="rounded-full border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-300">Low stock</span>
                          ) : (
                            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">OK</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            onClick={() => void saveStock(p.id)}
                            disabled={busyId === p.id}
                            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                              savedId === p.id
                                ? "border border-emerald-500/40 text-emerald-300"
                                : dirty
                                  ? "bg-accent text-white hover:opacity-90"
                                  : "border border-line text-muted"
                            }`}
                          >
                            {savedId === p.id ? "Saved" : "Save"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/* ================= product form ================= */

function ProductForm({
  draft,
  set,
  uploading,
  onImagesChosen,
  onCancel,
  onSubmit,
  saving,
}: {
  draft: Draft;
  set: <K extends keyof Draft>(key: K, value: Draft[K]) => void;
  uploading: boolean;
  onImagesChosen: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  saving: boolean;
}) {
  return (
    <form onSubmit={onSubmit} className="mt-5 space-y-8 rounded-2xl border border-line bg-card p-6">
      {/* --- basics --- */}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelCls}>
          <span className={labelTxt}>Product name *</span>
          <input required value={draft.name} onChange={(e) => set("name", e.target.value)} className={inputCls} placeholder="iPhone 17 Pro" />
        </label>
        <label className={labelCls}>
          <span className={labelTxt}>Brand</span>
          <input value={draft.brand} onChange={(e) => set("brand", e.target.value)} className={inputCls} placeholder="Apple" />
        </label>
        <label className={labelCls}>
          <span className={labelTxt}>Short tagline</span>
          <input value={draft.tagline} onChange={(e) => set("tagline", e.target.value)} className={inputCls} placeholder="Titanium. So strong. So light." />
        </label>
        <label className={labelCls}>
          <span className={labelTxt}>Badge</span>
          <select value={draft.badge} onChange={(e) => set("badge", e.target.value as Draft["badge"])} className={`${inputCls} bg-card`}>
            {BADGES.map((b) => (
              <option key={b || "none"} value={b}>
                {b || "No badge"}
              </option>
            ))}
          </select>
        </label>
        <label className={labelCls}>
          <span className={labelTxt}>Price (₦) *</span>
          <input required type="number" min={0} value={draft.price} onChange={(e) => set("price", e.target.value)} className={inputCls} placeholder="899500" />
        </label>
        <label className={labelCls}>
          <span className={labelTxt}>Old price (₦) — makes it a deal</span>
          <input type="number" min={0} value={draft.oldPrice} onChange={(e) => set("oldPrice", e.target.value)} className={inputCls} placeholder="999500" />
        </label>
        <label className={labelCls}>
          <span className={labelTxt}>Rating (0–5)</span>
          <input type="number" min={0} max={5} step="0.1" value={draft.rating} onChange={(e) => set("rating", e.target.value)} className={inputCls} />
        </label>
        <label className={labelCls}>
          <span className={labelTxt}>Number of reviews</span>
          <input type="number" min={0} value={draft.reviews} onChange={(e) => set("reviews", e.target.value)} className={inputCls} />
        </label>
        <label className={labelCls}>
          <span className={labelTxt}>Stock quantity</span>
          <input type="number" min={0} value={draft.stock} onChange={(e) => set("stock", e.target.value)} className={inputCls} />
        </label>
        <label className={labelCls}>
          <span className={labelTxt}>Category</span>
          <select value={draft.category} onChange={(e) => set("category", e.target.value as "phone" | "accessory")} className={`${inputCls} bg-card`}>
            <option value="phone">Phone</option>
            <option value="accessory">Accessory</option>
          </select>
        </label>
        <label className={labelCls}>
          <span className={labelTxt}>Condition</span>
          <select value={draft.condition} onChange={(e) => set("condition", e.target.value as "New" | "Used")} className={`${inputCls} bg-card`}>
            <option value="New">New</option>
            <option value="Used">Used</option>
          </select>
        </label>
        {draft.condition === "Used" && (
          <label className={labelCls}>
            <span className={labelTxt}>Used grade</span>
            <select value={draft.grade} onChange={(e) => set("grade", e.target.value as Draft["grade"])} className={`${inputCls} bg-card`}>
              <option value="">Not graded</option>
              <option value="Excellent">Excellent</option>
              <option value="Good">Good</option>
            </select>
          </label>
        )}
        <label className={labelCls}>
          <span className={labelTxt}>Storage options (comma-separated)</span>
          <input value={draft.storages} onChange={(e) => set("storages", e.target.value)} className={inputCls} placeholder="128GB, 256GB, 512GB" />
        </label>
        {draft.storages
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean).length > 0 && (
          <div className="sm:col-span-2">
            <p className={labelTxt}>Storage prices (₦) — optional</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              {draft.storages
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
                .map((s) => (
                  <label key={s} className="block">
                    <span className="text-xs text-muted">{s}</span>
                    <input
                      type="number"
                      min={0}
                      value={draft.storagePrices[s] ?? ""}
                      onChange={(e) =>
                        set("storagePrices", { ...draft.storagePrices, [s]: e.target.value })
                      }
                      placeholder="Auto"
                      className={inputCls}
                    />
                  </label>
                ))}
            </div>
            <p className="mt-2 text-xs text-muted">
              Leave a price blank to keep the automatic storage pricing, or type an exact price to
              override that option (applies to the product page, cart and checkout).
            </p>
          </div>
        )}
      </div>

      {/* --- colors --- */}
      <div>
        <p className={labelTxt}>Colors</p>
        <div className="mt-2 space-y-2">
          {draft.colors.map((c, i) => (
            <div key={i} className="flex items-center gap-3">
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(c.hex) ? c.hex : "#000000"}
                onChange={(e) =>
                  set(
                    "colors",
                    draft.colors.map((x, xi) => (xi === i ? { ...x, hex: e.target.value } : x))
                  )
                }
                aria-label={`Color picker for color ${i + 1}`}
                className="h-10 w-12 cursor-pointer rounded-lg border border-line bg-white/[0.03]"
              />
              <input
                value={c.name}
                onChange={(e) =>
                  set(
                    "colors",
                    draft.colors.map((x, xi) => (xi === i ? { ...x, name: e.target.value } : x))
                  )
                }
                placeholder="Color name"
                className="flex-1 rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
              />
              <input
                value={c.hex}
                onChange={(e) =>
                  set(
                    "colors",
                    draft.colors.map((x, xi) => (xi === i ? { ...x, hex: e.target.value } : x))
                  )
                }
                placeholder="#2c2c2e"
                className="w-28 rounded-xl border border-line bg-white/[0.03] px-4 py-2.5 text-sm focus:border-accent/60 focus:outline-none"
              />
              {draft.colors.length > 1 && (
                <button
                  type="button"
                  onClick={() => set("colors", draft.colors.filter((_, xi) => xi !== i))}
                  aria-label={`Remove color ${i + 1}`}
                  className="grid h-9 w-9 place-items-center rounded-full border border-line text-muted hover:text-red-300"
                >
                  ×
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => set("colors", [...draft.colors, { name: "", hex: "#2c2c2e" }])}
            className="rounded-full border border-line px-4 py-1.5 text-xs font-semibold text-muted transition hover:border-accent/60 hover:text-accent"
          >
            + Add color
          </button>
        </div>
      </div>

      {/* --- photos --- */}
      <div>
        <p className={labelTxt}>Photos * (first photo is the main one)</p>
        <div className="mt-2 flex flex-wrap gap-3">
          {draft.images.map((url, i) => (
            <div key={`${url}-${i}`} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt={`Product photo ${i + 1}`}
                className="h-24 w-24 rounded-xl border border-line object-cover"
              />
              {i === 0 && (
                <span className="absolute left-1 top-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-mint">
                  Main
                </span>
              )}
              <button
                type="button"
                onClick={() => set("images", draft.images.filter((_, xi) => xi !== i))}
                aria-label={`Remove photo ${i + 1}`}
                className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full border border-line bg-surface text-xs text-muted hover:text-red-300"
              >
                ×
              </button>
            </div>
          ))}
          <label className="grid h-24 w-24 cursor-pointer place-items-center rounded-xl border border-dashed border-line text-center text-xs text-muted transition hover:border-accent/60 hover:text-accent">
            {uploading ? "Uploading…" : "+ Upload"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
              multiple
              onChange={(e) => void onImagesChosen(e)}
              className="hidden"
              disabled={uploading}
            />
          </label>
        </div>
        <p className="mt-2 text-xs text-muted">
          PNG / JPG / WEBP. Photos upload to your Supabase storage bucket “product-images”.
        </p>
      </div>

      {/* --- description / highlights / specs --- */}
      <div className="grid gap-4">
        <label className={labelCls}>
          <span className={labelTxt}>Full description</span>
          <textarea
            rows={4}
            value={draft.description}
            onChange={(e) => set("description", e.target.value)}
            className={inputCls}
            placeholder="What makes this product great…"
          />
        </label>
        <label className={labelCls}>
          <span className={labelTxt}>Highlights — one per line</span>
          <textarea
            rows={4}
            value={draft.highlights}
            onChange={(e) => set("highlights", e.target.value)}
            className={inputCls}
            placeholder={"A18 Pro chip\n48MP camera\n1-year warranty"}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ["display", "Display"],
              ["chip", "Chip"],
              ["camera", "Camera"],
              ["battery", "Battery"],
              ["os", "Operating system"],
              ["weight", "Weight"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className={labelCls}>
              <span className={labelTxt}>Specs — {label}</span>
              <input
                value={draft.specs[key]}
                onChange={(e) => set("specs", { ...draft.specs, [key]: e.target.value })}
                className={inputCls}
              />
            </label>
          ))}
        </div>
      </div>

      {/* --- sections --- */}
      <div>
        <p className={labelTxt}>Where should this product appear?</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {SECTION_IDS.map((s) => {
            const active = draft.sections.includes(s.id);
            return (
              <label
                key={s.id}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition ${
                  active ? "border-accent bg-accent/10 text-white" : "border-line bg-white/[0.02] text-soft hover:border-line-2"
                }`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) =>
                    set(
                      "sections",
                      e.target.checked
                        ? [...draft.sections, s.id]
                        : draft.sections.filter((x) => x !== s.id)
                    )
                  }
                  className="h-4 w-4 rounded border-line bg-white/5 accent-[#5b7cfa]"
                />
                {s.label}
              </label>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted">
          Not sure? Leave “Shop only” — the product still appears in the shop grid and search.
        </p>
      </div>

      <label className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={draft.active}
          onChange={(e) => set("active", e.target.checked)}
          className="h-4 w-4 rounded border-line bg-white/5 accent-[#5b7cfa]"
        />
        <span className="text-soft">Visible on the site (uncheck to hide without deleting)</span>
      </label>

      <div className="flex justify-end gap-3 border-t border-line pt-5">
        <button
          type="button"
          onClick={onCancel}
          className="btn-ghost rounded-full px-6 py-2.5 text-sm font-semibold"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving || uploading}
          className="btn-primary rounded-full px-8 py-2.5 text-sm font-semibold disabled:opacity-60"
        >
          {saving ? "Saving…" : draft.dbId ? "Save changes" : "Publish product"}
        </button>
      </div>
    </form>
  );
}
