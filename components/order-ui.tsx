import Link from "next/link";

export type OrderItemRow = {
  id: string;
  name: string;
  storage: string;
  color: string;
  qty: number;
  unit_price: number;
};

export type OrderRow = {
  id: string;
  order_code: string;
  status: string;
  total: number;
  payment_method: string;
  created_at: string;
  order_items: OrderItemRow[];
  // admin-only fields (optional for the customer view)
  customer_name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
  promo_code?: string | null;
};

export const STATUS_STYLES: Record<string, string> = {
  new: "bg-accent/15 text-accent",
  paid: "bg-amber-400/15 text-amber-300",
  shipped: "bg-sky-400/15 text-sky-300",
  delivered: "bg-mint/15 text-mint",
  cancelled: "bg-red-500/15 text-red-300",
};

export const STATUS_ORDER = ["new", "paid", "shipped", "delivered", "cancelled"] as const;

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${STATUS_STYLES[status] ?? "bg-white/10 text-soft"}`}>
      {status}
    </span>
  );
}

export function LoadingBlock() {
  return (
    <div className="flex items-center justify-center py-32">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
    </div>
  );
}

export function NotConnected({ what }: { what: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-28 text-center">
      <h1 className="text-2xl font-bold">{what}</h1>
      <p className="text-sm leading-relaxed text-muted">
        The backend isn&apos;t connected yet. Set{" "}
        <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and run{" "}
        <code className="rounded bg-white/10 px-1.5 py-0.5 text-xs">supabase/schema.sql</code>.
      </p>
      <Link href="/" className="btn-ghost mt-2 rounded-full px-7 py-3 text-sm font-semibold">
        Back to home
      </Link>
    </div>
  );
}
