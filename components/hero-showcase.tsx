"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Product } from "@/lib/types";
import { formatPrice } from "@/lib/products";
import { productHref } from "@/lib/product-store";
import { asset } from "@/lib/paths";

export default function HeroShowcase({ phones }: { phones: Product[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setIndex((i) => (i + 1) % phones.length);
    }, 3800);
    return () => clearInterval(timer);
  }, [paused, phones.length]);

  return (
    <div
      className="card-glow floaty relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="rounded-[2rem] border border-line bg-gradient-to-b from-[#17171f] to-[#0d0d13] p-6">
        <div className="overflow-hidden rounded-3xl">
          <div
            className="flex transition-transform duration-700 ease-out"
            style={{ transform: `translateX(-${index * 100}%)` }}
          >
            {phones.map((phone) => (
              <div key={phone.id} className="w-full shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={asset(phone.image)}
                  alt={phone.name}
                  className="aspect-square w-full object-cover"
                />
                <div className="mt-5 flex items-center justify-between rounded-2xl border border-line bg-white/[0.03] p-4">
                  <div>
                    <p className="text-xs uppercase tracking-widest text-muted">{phone.brand}</p>
                    <p className="mt-0.5 font-semibold">{phone.name}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-gradient">{formatPrice(phone.price)}</p>
                    <Link
                      href={productHref(phone)}
                      className="text-xs font-medium text-accent hover:underline"
                    >
                      View details →
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center gap-2">
          {phones.map((phone, i) => (
            <button
              key={phone.id}
              onClick={() => setIndex(i)}
              aria-label={`Show ${phone.name}`}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === index ? "w-6 bg-accent" : "w-1.5 bg-white/20 hover:bg-white/40"
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
