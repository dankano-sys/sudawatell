"use client";

import { useMemo } from "react";
import { Product } from "@/lib/types";
import { dbSectionProducts, useRegistryVersion } from "@/lib/product-store";
import HeroShowcase from "./hero-showcase";
import ProductCard from "./product-card";

/**
 * Homepage section grids that render dashboard products too.
 * The page itself is statically exported; these client components append
 * everything the admin added (sections: hero/featured/deal/new/accessories/used)
 * after hydration.
 */

export function DbGrid({
  section,
  staticItems,
  limit,
  gridClass = "mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3",
}: {
  section: string;
  staticItems: Product[];
  limit?: number;
  gridClass?: string;
}) {
  const version = useRegistryVersion();
  const items = useMemo(() => {
    const db = dbSectionProducts(section);
    const merged: Product[] = [...db, ...staticItems];
    const seen = new Set<string>();
    const unique = merged.filter((p) => {
      const key = `${p.source ?? "catalog"}-${p.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return limit ? unique.slice(0, limit) : unique;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, staticItems, limit, version]);

  return (
    <div className={gridClass}>
      {items.map((product) => (
        <ProductCard key={`${product.source ?? "catalog"}-${product.id}`} product={product} />
      ))}
    </div>
  );
}

export function DbHero({ staticPhones }: { staticPhones: Product[] }) {
  const version = useRegistryVersion();
  const phones = useMemo(() => {
    const db = dbSectionProducts("hero");
    const merged = [...db, ...staticPhones];
    const seen = new Set<string>();
    return merged
      .filter((p) => {
        const key = `${p.source ?? "catalog"}-${p.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .filter((p) => p.image);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staticPhones, version]);

  if (phones.length === 0) return null;
  return <HeroShowcase phones={phones} />;
}
