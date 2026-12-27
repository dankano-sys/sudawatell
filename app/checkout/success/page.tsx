"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatPrice } from "@/lib/products";

type Order = {
  id: string;
  name: string;
  email: string;
  total: number;
  count: number;
  items: { name: string; storage: string; color: string; qty: number }[];
};

function SuccessContent() {
  const params = useSearchParams();
  const orderId = params.get("order") || "";
  const [order, setOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (!orderId) return;
    try {
      const raw = sessionStorage.getItem(`sudatell-order-${orderId}`);
      if (raw) setOrder(JSON.parse(raw));
    } catch {
      // ignore
    }
  }, [orderId]);

  const delivery = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  const deliveryLabel = delivery.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-20 text-center sm:px-6">
      <span className="grid h-20 w-20 place-items-center rounded-full bg-mint/10 text-mint">
        <svg className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
        </svg>
      </span>
      <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-4xl">Order confirmed</h1>
      <p className="mt-3 max-w-md text-muted">
        Thanks{order ? `, ${order.name.split(" ")[0]}` : ""}! Your order has been placed and a
        confirmation email {order ? `was sent to ${order.email}` : "is on its way"}.
      </p>

      <div className="mt-8 w-full rounded-2xl border border-line bg-card p-6 text-left">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-muted">Order number</p>
            <p className="mt-1 font-mono text-lg font-semibold text-accent">{orderId || "NV-DEMO"}</p>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-widest text-muted">Estimated delivery</p>
            <p className="mt-1 font-semibold">{deliveryLabel}</p>
          </div>
        </div>

        {order && (
          <div className="mt-6 border-t border-line pt-5">
            <p className="text-sm font-semibold">Items</p>
            <ul className="mt-3 space-y-2 text-sm">
              {order.items.map((item, i) => (
                <li key={i} className="flex justify-between gap-4 text-soft">
                  <span>
                    {item.name} <span className="text-muted">({item.storage}, {item.color}) × {item.qty}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex justify-between border-t border-line pt-4 text-base">
              <span className="font-semibold">Total paid</span>
              <span className="font-bold">{formatPrice(order.total)}</span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/products" className="btn-primary rounded-full px-7 py-3 text-sm font-semibold">
          Continue shopping
        </Link>
        <Link href="/account" className="btn-ghost rounded-full px-7 py-3 text-sm font-semibold">
          My orders
        </Link>
      </div>
      <p className="mt-5 text-xs text-muted">
        Orders placed while signed in are tracked automatically in{" "}
        <Link href="/account" className="text-accent underline underline-offset-2">
          your account
        </Link>
        .
      </p>
    </div>
  );
}

export default function SuccessPage() {
  return (
    <Suspense>
      <SuccessContent />
    </Suspense>
  );
}
