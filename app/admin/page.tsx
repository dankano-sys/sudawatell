"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabase, getStockRows, saveStockRow, syncStockFromCatalog, isSupabaseConfigured, type StockRow } from "@/lib/supabase";
import { useAuth } from "@/components/auth-context";
import { catalog, formatPrice } from "@/lib/products";
import type { Product } from "@/lib/types";
import {
  STATUS_ORDER,
  STATUS_STYLES,
  StatusPill,
  LoadingBlock,
  NotConnected,
  type OrderRow,
} from "@/components/order-ui";

type Subscriber = { id: string; email: string; source: string; created_at: string };

type StockDraft = { stock: number; threshold: number };

type Stats = { orders: number; revenue: number; subscribers: number; lowStock: number };

export default function AdminPage() {
  const { user, isAdmin, loading } = useAuth();
  const [tab, setTab] = useState<"orders" | "subscribers" | "inventory">("orders");
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [subs, setSubs] = useState<Subscriber[] | null>(null);
  const [stockRows, setStockRows] = useState<StockRow[] | null>(null);
  const [stockDrafts, setStockDrafts] = useState<Record<string, StockDraft>>({});
  const [syncing, setSyncing] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { data, error: err } = await supabase
      .from("orders")
      .select(
        "id, order_code, customer_name, email, phone, address, city, state, zip, country, status, total, payment_method, promo_code, created_at, order_items(id, name, storage, color, qty, unit_price)"
      )
      .order("created_at", { ascending: false });
    if (err) setError(err.message);
    else setOrders((data as unknown as OrderRow[]) ?? []);
  }, []);

  const loadSubs = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { data, error: err } = await supabase
      .from("subscribers")
      .select("id, email, source, created_at")
      .order("created_at", { ascending: false });
    if (err) setError(err.message);
    else setSubs(data ?? []);
  }, []);

  const loadStock = useCallback(async () => {
    try {
      const rows = await getStockRows();
      setStockRows(rows);
      setStockDrafts((prev) => {
        const next: Record<string, StockDraft> = {};
        for (const p of catalog) {
          const row = rows.find((r) => r.product_id === p.id);
          next[p.id] = prev[p.id] ?? {
            stock: row ? row.stock : p.stock,
            threshold: row ? row.low_stock_threshold : 5,
          };
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load inventory.");
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void loadOrders();
    void loadSubs();
    void loadStock();
  }, [isAdmin, loadOrders, loadSubs, loadStock]);

  const stats: Stats | null = useMemo(() => {
    if (!orders || !subs || !stockRows) return null;
    return {
      orders: orders.length,
      revenue: orders
        .filter((o) => o.status !== "cancelled")
        .reduce((sum, o) => sum + Number(o.total), 0),
      subscribers: subs.length,
      lowStock: stockRows.filter((r) => r.stock <= r.low_stock_threshold).length,
    };
  }, [orders, subs, stockRows]);

  /** catalog rows for the inventory tab, low-stock first, untracked last */
  const stockMap = useMemo(
    () => new Map((stockRows ?? []).map((r) => [r.product_id, r])),
    [stockRows]
  );

  const inventory: Product[] = useMemo(() => {
    const rank = (p: Product) => {
      const row = stockMap.get(p.id);
      if (!row) return 2;
      return row.stock <= row.low_stock_threshold ? 0 : 1;
    };
    return [...catalog].sort((a, b) => rank(a) - rank(b));
  }, [stockMap]);

  const filtered = useMemo(() => {
    if (!orders) return null;
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.order_code.toLowerCase().includes(q) ||
        (o.customer_name ?? "").toLowerCase().includes(q) ||
        (o.email ?? "").toLowerCase().includes(q)
      );
    });
  }, [orders, query, statusFilter]);

  if (!isSupabaseConfigured) return <NotConnected what="Admin dashboard" />;
  if (loading) return <LoadingBlock />;

  if (!user) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-28 text-center">
        <h1 className="text-2xl font-bold">Admin sign in required</h1>
        <p className="text-sm text-muted">Sign in with an account that is on the admin allow-list.</p>
        <Link href="/login" className="btn-primary mt-2 rounded-full px-8 py-3 text-sm font-semibold">
          Sign in
        </Link>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-28 text-center">
        <h1 className="text-2xl font-bold">Access denied</h1>
        <p className="text-sm leading-relaxed text-muted">
          {user.email} is not on the admin allow-list. In Supabase run:
          <code className="mt-2 block rounded-xl bg-white/[0.06] px-4 py-3 text-left text-xs leading-relaxed">
            insert into public.admins (user_id, email){"\n"}
            select id, email from auth.users{"\n"}
            where email = &apos;{user.email}&apos;;
          </code>
        </p>
        <Link href="/" className="btn-ghost mt-2 rounded-full px-7 py-3 text-sm font-semibold">
          Back to home
        </Link>
      </div>
    );
  }

  async function changeStatus(order: OrderRow, status: string) {
    setBusyId(order.id);
    setError(null);
    try {
      const supabase = getSupabase();
      const { error: err } = await supabase!
        .from("orders")
        .update({ status })
        .eq("id", order.id);
      if (err) throw err;
      setOrders((prev) =>
        prev ? prev.map((o) => (o.id === order.id ? { ...o, status } : o)) : prev
      );
    } catch {
      setError("Failed to update status.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeOrder(order: OrderRow) {
    if (!confirm(`Delete order ${order.order_code}? This cannot be undone.`)) return;
    setBusyId(order.id);
    setError(null);
    try {
      const supabase = getSupabase();
      const { error: err } = await supabase!.from("orders").delete().eq("id", order.id);
      if (err) throw err;
      setOrders((prev) => (prev ? prev.filter((o) => o.id !== order.id) : prev));
    } catch {
      setError("Failed to delete order.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeSub(s: Subscriber) {
    if (!confirm(`Remove ${s.email} from the newsletter?`)) return;
    try {
      const supabase = getSupabase();
      const { error: err } = await supabase!.from("subscribers").delete().eq("id", s.id);
      if (err) throw err;
      setSubs((prev) => (prev ? prev.filter((x) => x.id !== s.id) : prev));
    } catch {
      setError("Failed to remove subscriber.");
    }
  }

  async function saveStock(productId: string) {
    const draft = stockDrafts[productId];
    if (!draft) return;
    setBusyId(productId);
    setError(null);
    try {
      await saveStockRow(productId, Math.max(0, Math.floor(draft.stock)), Math.max(0, Math.floor(draft.threshold)));
      await loadStock();
      setSavedId(productId);
      setTimeout(() => setSavedId((id) => (id === productId ? null : id)), 1500);
    } catch {
      setError("Failed to save stock.");
    } finally {
      setBusyId(null);
    }
  }

  async function syncCatalog() {
    setSyncing(true);
    setError(null);
    try {
      await syncStockFromCatalog(catalog.map((p) => ({ product_id: p.id, stock: p.stock })));
      await loadStock();
    } catch {
      setError("Failed to sync inventory from catalog.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Admin</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">Store dashboard</h1>
        </div>
        <Link href="/" className="btn-ghost rounded-full px-6 py-2.5 text-sm font-semibold">
          View store
        </Link>
      </div>

      {/* stats */}
      {stats && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Orders", value: String(stats.orders) },
            { label: "Revenue (excl. cancelled)", value: formatPrice(stats.revenue) },
            { label: "Newsletter subscribers", value: String(stats.subscribers) },
            { label: "Low-stock products", value: String(stats.lowStock), danger: stats.lowStock > 0 },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-line bg-card p-6">
              <p className="text-xs uppercase tracking-widest text-muted">{card.label}</p>
              <p className={`mt-2 text-2xl font-bold ${card.danger ? "text-red-300" : ""}`}>{card.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* tabs */}
      <div className="mt-8 flex gap-2">
        {(["orders", "subscribers", "inventory"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-full px-5 py-2 text-sm font-semibold capitalize transition ${
              tab === t ? "bg-accent text-white" : "border border-line text-muted hover:text-white"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {error && (
        <p className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {tab === "orders" ? (
        <>
          {/* filters */}
          <div className="mt-5 flex flex-wrap gap-3">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code, name or email…"
              className="w-full max-w-xs rounded-full border border-line bg-white/[0.04] px-4 py-2.5 text-sm placeholder:text-muted focus:border-accent/60 focus:outline-none"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-full border border-line bg-card px-4 py-2.5 text-sm capitalize focus:border-accent/60 focus:outline-none"
            >
              <option value="all">All statuses</option>
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {filtered === null ? (
            <div className="mt-8 flex justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="mt-8 rounded-2xl border border-line bg-card px-6 py-14 text-center text-sm text-muted">
              No orders match.
            </p>
          ) : (
            <div className="mt-5 space-y-3">
              {filtered.map((order) => (
                <div key={order.id} className="rounded-2xl border border-line bg-card">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-3 p-5">
                    <button
                      onClick={() => setExpanded(expanded === order.id ? null : order.id)}
                      className="min-w-32 text-left"
                    >
                      <p className="font-mono text-sm font-semibold text-accent">{order.order_code}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {new Date(order.created_at).toLocaleDateString("en-US", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </p>
                    </button>
                    <div className="min-w-40 flex-1">
                      <p className="text-sm font-medium">{order.customer_name}</p>
                      <p className="text-xs text-muted">{order.email}</p>
                    </div>
                    <StatusPill status={order.status} />
                    <span className="text-sm font-bold">{formatPrice(Number(order.total))}</span>
                    <select
                      value={order.status}
                      disabled={busyId === order.id}
                      onChange={(e) => void changeStatus(order, e.target.value)}
                      className={`rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold capitalize focus:outline-none disabled:opacity-50 ${
                        STATUS_STYLES[order.status] ?? ""
                      }`}
                    >
                      {STATUS_ORDER.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => void removeOrder(order)}
                      disabled={busyId === order.id}
                      aria-label={`Delete order ${order.order_code}`}
                      className="grid h-8 w-8 place-items-center rounded-full border border-red-500/40 text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                      </svg>
                    </button>
                  </div>

                  {expanded === order.id && (
                    <div className="border-t border-line px-5 py-4 text-sm">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <p className="text-xs uppercase tracking-widest text-muted">Ship to</p>
                          <p className="mt-1.5 text-soft">
                            {order.address}, {order.city}, {order.state} {order.zip},{" "}
                            {order.country}
                          </p>
                          <p className="mt-1 text-muted">Phone: {order.phone || "—"}</p>
                        </div>
                        <div>
                          <p className="text-xs uppercase tracking-widest text-muted">Payment</p>
                          <p className="mt-1.5 text-soft">
                            {order.payment_method === "delivery" ? "Pay on delivery" : "Card"} ·{" "}
                            {order.promo_code ? `Promo ${order.promo_code}` : "No promo"}
                          </p>
                        </div>
                      </div>
                      <ul className="mt-4 space-y-2 border-t border-line pt-3">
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
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      ) : tab === "subscribers" ? (
        <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-card">
          {subs === null ? (
            <div className="flex justify-center py-14">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
            </div>
          ) : subs.length === 0 ? (
            <p className="px-6 py-14 text-center text-sm text-muted">No subscribers yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-widest text-muted">
                  <th className="px-5 py-3 font-medium">Email</th>
                  <th className="px-5 py-3 font-medium">Source</th>
                  <th className="px-5 py-3 font-medium">Joined</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody>
                {subs.map((s) => (
                  <tr key={s.id} className="border-b border-line/60 last:border-0">
                    <td className="px-5 py-3 text-soft">{s.email}</td>
                    <td className="px-5 py-3 text-muted">{s.source}</td>
                    <td className="px-5 py-3 text-muted">
                      {new Date(s.created_at).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => void removeSub(s)}
                        className="rounded-full border border-red-500/40 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/10"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              Stock decreases automatically with every order. When a product
              reaches its threshold you get a low-stock warning in your order
              email and WhatsApp alerts.
            </p>
            <button
              onClick={() => void syncCatalog()}
              disabled={syncing}
              className="rounded-full border border-line px-5 py-2 text-sm font-semibold transition hover:border-accent/60 disabled:opacity-50"
            >
              {syncing ? "Syncing…" : "Track all catalog products"}
            </button>
          </div>

          {stockRows === null ? (
            <div className="mt-8 flex justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
            </div>
          ) : (
            <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-card">
              <table className="w-full text-sm">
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
                  {inventory.map((p) => {
                    const row = stockMap.get(p.id);
                    const draft = stockDrafts[p.id] ?? { stock: p.stock, threshold: 5 };
                    const low = !!row && row.stock <= row.low_stock_threshold;
                    const dirty =
                      !row ||
                      draft.stock !== row.stock ||
                      draft.threshold !== row.low_stock_threshold;
                    return (
                      <tr key={p.id} className="border-b border-line/60 last:border-0">
                        <td className="px-5 py-3">
                          <p className="font-medium text-soft">{p.name}</p>
                          <p className="text-xs text-muted">{p.brand} · catalog default {p.stock}</p>
                        </td>
                        <td className="px-5 py-3">
                          <input
                            type="number"
                            min={0}
                            value={draft.stock}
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
                            value={draft.threshold}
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
          )}
        </div>
      )}
    </div>
  );
}
