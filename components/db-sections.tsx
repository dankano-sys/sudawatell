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
    const seen = new Set<string>();
    const unique: Product[] = [];
    for (const p of [...db, ...staticItems]) {
      if (seen.has(p.slug)) continue; // imported products hide their static twin
      seen.add(p.slug);
      unique.push(p);
    }
    return limit ? unique.slice(0, limit) : unique;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, staticItems, limit, version]);

  return (
    <div className={gridClass}>
      {items.map((product) => (
        <ProductCard key={product.slug} product={product} />
      ))}
    </div>
  );
}

export function DbHero({ staticPhones }: { staticPhones: Product[] }) {
  const version = useRegistryVersion();
  const phones = useMemo(() => {
    const db = dbSectionProducts("hero");
    const seen = new Set<string>();
    return [...db, ...staticPhones]
      .filter((p) => {
        if (seen.has(p.slug)) return false; // imported products hide their static twin
        seen.add(p.slug);
        return true;
      })
      .filter((p) => p.image);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staticPhones, version]);

  if (phones.length === 0) return null;
  return <HeroShowcase phones={phones} />;
}
