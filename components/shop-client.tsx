"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { products, usedPhones, accessories, formatPrice } from "@/lib/products";
import { useRegistryVersion, allRegistryProducts, dedupeDbFirst } from "@/lib/product-store";
import ProductCard from "./product-card";

type SortKey = "featured" | "price-asc" | "price-desc" | "rating" | "newest";

const priceBuckets = [
  { id: "under-750k", label: "Under ₦750,000", min: 0, max: 749999 },
  { id: "750k-1.25m", label: "₦750,000 – ₦1,249,999", min: 750000, max: 1249999 },
  { id: "1.25m-1.75m", label: "₦1,250,000 – ₦1,749,999", min: 1250000, max: 1749999 },
  { id: "1.75m-plus", label: "₦1,750,000+", min: 1750000, max: Infinity },
];

export default function ShopClient() {
  const params = useSearchParams();
  const initialBrand = params.get("brand") || "";
  const initialQ = params.get("q") || "";
  const dealsOnly = params.get("deals") === "1";
  const newOnly = params.get("new") === "1";
  const viewType = params.get("type"); // "accessories" | "used" | null
  const registryVersion = useRegistryVersion();

  const baseList = useMemo(() => {
    // Dashboard-managed products first (they're newest), then the built-in catalog.
    const db = allRegistryProducts().filter((p) => p.source === "db");
    const dbFiltered =
      viewType === "accessories"
        ? db.filter((p) => p.category === "accessory")
        : viewType === "used"
          ? db.filter((p) => p.condition === "Used")
          : db.filter((p) => p.category === "phone");
    if (viewType === "accessories") return dedupeDbFirst([...dbFiltered, ...accessories]);
    if (viewType === "used") return dedupeDbFirst([...dbFiltered, ...usedPhones]);
    return dedupeDbFirst([...dbFiltered, ...products, ...usedPhones]);
  }, [viewType, registryVersion]);

  const viewBrands = useMemo(
    () => Array.from(new Set(baseList.map((p) => p.brand))),
    [baseList]
  );

  const [query, setQuery] = useState(initialQ);
  const [selectedBrands, setSelectedBrands] = useState<string[]>(
    initialBrand ? [initialBrand] : []
  );
  const [selectedPrices, setSelectedPrices] = useState<string[]>([]);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("featured");
  const [mobileFilters, setMobileFilters] = useState(false);

  useEffect(() => {
    setQuery(initialQ);
  }, [initialQ]);

  useEffect(() => {
    setSelectedBrands(initialBrand ? [initialBrand] : []);
  }, [initialBrand]);

  const filtered = useMemo(() => {
    let list = baseList.filter((p) => {
      if (dealsOnly && !p.oldPrice && !p.sections?.includes("deal")) return false;
      if (newOnly && !p.isNew && !p.sections?.includes("new")) return false;
      if (selectedBrands.length && !selectedBrands.includes(p.brand)) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const haystack = `${p.name} ${p.brand} ${p.tagline} ${p.specs?.chip ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (selectedPrices.length) {
        const buckets = priceBuckets.filter((b) => selectedPrices.includes(b.id));
        if (!buckets.some((b) => p.price >= b.min && p.price <= b.max)) return false;
      }
      return true;
    });

    switch (sort) {
      case "price-asc":
        list = [...list].sort((a, b) => a.price - b.price);
        break;
      case "price-desc":
        list = [...list].sort((a, b) => b.price - a.price);
        break;
      case "rating":
        list = [...list].sort((a, b) => b.rating - a.rating);
        break;
      case "newest":
        list = [...list].sort((a, b) => Number(b.isNew) - Number(a.isNew));
        break;
      default:
        list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
    }
    return list;
  }, [baseList, dealsOnly, newOnly, selectedBrands, inStockOnly, query, selectedPrices, sort]);

  function toggleBrand(brand: string) {
    setSelectedBrands((prev) =>
      prev.includes(brand) ? prev.filter((b) => b !== brand) : [...prev, brand]
    );
  }

  function togglePrice(id: string) {
    setSelectedPrices((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  }

  function resetFilters() {
    setQuery("");
    setSelectedBrands([]);
    setSelectedPrices([]);
    setInStockOnly(false);
    setSort("featured");
  }

  const activeFilters =
    selectedBrands.length + selectedPrices.length + (inStockOnly ? 1 : 0) + (query ? 1 : 0);

  const filters = (
    <div className="space-y-7">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-widest text-soft">Brand</h3>
        <div className="mt-3 space-y-2.5">
          {viewBrands.map((brand) => {
            const count = baseList.filter((p) => p.brand === brand).length;
            const active = selectedBrands.includes(brand);
            return (
              <label key={brand} className="flex cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggleBrand(brand)}
                  className="h-4 w-4 rounded border-line bg-white/5 accent-[#5b7cfa]"
                />
                <span className={active ? "text-white" : "text-soft"}>{brand}</span>
                <span className="ml-auto text-xs text-muted">{count}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-widest text-soft">Price</h3>
        <div className="mt-3 space-y-2.5">
          {priceBuckets.map((bucket) => {
            const active = selectedPrices.includes(bucket.id);
            return (
              <label key={bucket.id} className="flex cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => togglePrice(bucket.id)}
                  className="h-4 w-4 rounded border-line bg-white/5 accent-[#5b7cfa]"
                />
                <span className={active ? "text-white" : "text-soft"}>{bucket.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-widest text-soft">Availability</h3>
        <label className="mt-3 flex cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
            className="h-4 w-4 rounded border-line bg-white/5 accent-[#5b7cfa]"
          />
          <span className={inStockOnly ? "text-white" : "text-soft"}>In stock only</span>
        </label>
      </div>

      {activeFilters > 0 && (
        <button
          onClick={resetFilters}
          className="w-full rounded-full border border-line py-2 text-sm font-medium text-muted transition hover:border-red-400/50 hover:text-red-300"
        >
          Clear all filters
        </button>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Catalog</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            {viewType === "accessories"
              ? "Accessories"
              : viewType === "used"
                ? "Used phones"
                : dealsOnly
                  ? "Deals"
                  : newOnly
                    ? "New arrivals"
                    : selectedBrands.length === 1
                      ? selectedBrands[0]
                      : "All phones"}
          </h1>
          <p className="mt-2 text-sm text-muted">
            {filtered.length} {viewType === "accessories" ? (filtered.length === 1 ? "item" : "items") : filtered.length === 1 ? "phone" : "phones"}
            {selectedBrands.length === 1 && ` · ${selectedBrands[0]}`}
            {query && ` · “${query}”`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <svg
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z" />
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search this catalog…"
              className="w-56 rounded-full border border-line bg-white/[0.04] py-2.5 pl-10 pr-4 text-sm placeholder:text-muted focus:border-accent/60 focus:outline-none sm:w-72"
            />
          </div>
          <button
            onClick={() => setMobileFilters((v) => !v)}
            className="btn-ghost rounded-full px-4 py-2.5 text-sm font-medium lg:hidden"
          >
            Filters{activeFilters > 0 ? ` (${activeFilters})` : ""}
          </button>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="rounded-full border border-line bg-card py-2.5 pl-4 pr-9 text-sm text-soft focus:border-accent/60 focus:outline-none"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
            <option value="rating">Highest rated</option>
            <option value="newest">Newest first</option>
          </select>
        </div>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-[230px_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-24 rounded-2xl border border-line bg-card p-6">{filters}</div>
        </aside>

        {mobileFilters && (
          <div className="rounded-2xl border border-line bg-card p-6 lg:hidden">{filters}</div>
        )}

        <div>
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-line py-24 text-center">
              <p className="text-lg font-semibold">No phones match those filters</p>
              <p className="text-sm text-muted">Try removing a filter or searching for something else.</p>
              <button onClick={resetFilters} className="btn-primary rounded-full px-6 py-2.5 text-sm font-semibold">
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
