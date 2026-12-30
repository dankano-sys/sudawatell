"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getSupabase, isSupabaseConfigured, signOut, notifyOrderEmail } from "@/lib/supabase";
import { useAuth } from "@/components/auth-context";
import { formatPrice } from "@/lib/products";
import {

  StatusPill,
  LoadingBlock,
  NotConnected,
  type OrderRow,
} from "@/components/order-ui";

export default function AccountPage() {
  const { user, loading } = useAuth();
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !user) return;
    const { data, error: err } = await supabase
      .from("orders")
      .select(
        "id, order_code, status, total, payment_method, created_at, customer_name, email, phone, order_items(id, name, storage, color, qty, unit_price)"
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    if (err) setError(err.message);
    else setOrders((data as unknown as OrderRow[]) ?? []);
  }, [user]);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  if (!isSupabaseConfigured) return <NotConnected what="My orders" />;
  if (loading) return <LoadingBlock />;

  if (!user) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-28 text-center">
        <h1 className="text-2xl font-bold">Sign in to see your orders</h1>
        <p className="text-sm text-muted">
          Track deliveries, review items and cancel recent orders from your account.
        </p>
        <Link href="/login" className="btn-primary mt-2 rounded-full px-8 py-3 text-sm font-semibold">
          Sign in
        </Link>
      </div>
    );
  }

  async function cancelOrder(order: OrderRow) {
    if (cancelling || order.status !== "new") return;
    setCancelling(order.id);
    try {
      const supabase = getSupabase();
      const { error: err } = await supabase!
        .from("orders")
        .update({ status: "cancelled" })
        .eq("id", order.id)
        .eq("status", "new");
      if (err) throw err;
      // customer cancellation email (admin gets notified too)
      void notifyOrderEmail(
        "UPDATE",
        { ...order, status: "cancelled" },
        { ...order, status: "new" }
      );
      await load();
    } catch {
      setError("Couldn't cancel the order. Please try again.");
    } finally {
      setCancelling(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">My account</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">My orders</h1>
          <p className="mt-1 text-sm text-muted">Signed in as {user.email}</p>
        </div>
        <button
          onClick={() => void signOut()}
          className="btn-ghost rounded-full px-6 py-2.5 text-sm font-semibold"
        >
          Sign out
        </button>
      </div>

      {error && (
        <p className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {orders === null ? (
        <div className="mt-10 flex justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-10 flex flex-col items-center gap-4 rounded-2xl border border-line bg-card px-6 py-16 text-center">
          <p className="text-lg font-semibold">No orders yet</p>
          <p className="text-sm text-muted">
            Orders you place while signed in appear here automatically. Guest orders can&apos;t be linked
            after the fact — sign in before checking out next time.
          </p>
          <Link href="/products" className="btn-primary rounded-full px-7 py-3 text-sm font-semibold">
            Shop phones
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {orders.map((order) => (
            <div key={order.id} className="rounded-2xl border border-line bg-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-sm font-semibold text-accent">{order.order_code}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    {new Date(order.created_at).toLocaleDateString("en-US", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}{" "}
                    · {order.payment_method === "delivery" ? "Pay on delivery" : "Card"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusPill status={order.status} />
                  <span className="text-sm font-bold">{formatPrice(Number(order.total))}</span>
                </div>
              </div>

              <ul className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
                {order.order_items?.map((item) => (
                  <li key={item.id} className="flex justify-between gap-4 text-soft">
                    <span>
                      {item.name}{" "}
                      <span className="text-muted">
                        ({item.storage}, {item.color}) × {item.qty}
                      </span>
                    </span>
                    <span>{formatPrice(Number(item.unit_price) * item.qty)}</span>
                  </li>
                ))}
              </ul>

              {order.status === "new" && (
                <div className="mt-4 flex justify-end">
                  <button
                    onClick={() => void cancelOrder(order)}
                    disabled={cancelling === order.id}
                    className="rounded-full border border-red-500/40 px-5 py-2 text-xs font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
                  >
                    {cancelling === order.id ? "Cancelling…" : "Cancel order"}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
