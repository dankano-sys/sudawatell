// Supabase Edge Function — order emails
// -------------------------------------
// Sends customer receipts/status emails and admin alerts via Resend, and
// decrements inventory after every new order. Can be invoked two ways:
//   1. Directly from the site (lib/supabase.ts → notifyOrderEmail) with the
//      public anon key — this is the default path, no webhook setup needed.
//   2. By the optional database webhook in supabase/email-webhook.sql with
//      the ORDER_EMAILS_WEBHOOK_SECRET.
// The email_log table (supabase/admin-setup.sql) makes every event fire
// exactly once, so both paths can coexist without double-sending.
//
// Deploy:
//   supabase functions deploy order-emails
//   supabase secrets set RESEND_API_KEY=re_xxx ADMIN_EMAIL=owner@yourshop.com \
//     EMAIL_FROM="Sudatell <onboarding@resend.dev>" STORE_URL=https://your-site \
//     ORDER_EMAILS_WEBHOOK_SECRET=xxx ADMIN_WHATSAPP=2348012345678 \
//     CALLMEBOT_APIKEY=... (optional WhatsApp alerts; or WHATSAPP_TOKEN +
//     WHATSAPP_PHONE_NUMBER_ID for the official Cloud API)
//
// Secrets SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are
// injected by the platform automatically.

const WEBHOOK_SECRET = Deno.env.get("ORDER_EMAILS_WEBHOOK_SECRET") ?? "";
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const EMAIL_FROM = Deno.env.get("EMAIL_FROM") ?? "Sudatell <onboarding@resend.dev>";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
// Injected automatically by the Edge runtime. The site itself calls this
// function with the public anon key (see notifyOrderEmail in lib/supabase.ts).
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

// --- admin notification channels ----------------------------------------
const ADMIN_EMAIL = Deno.env.get("ADMIN_EMAIL") ?? ""; // "owner@yourshop.com"
const ADMIN_WHATSAPP = (Deno.env.get("ADMIN_WHATSAPP") ?? "").replace(/\D/g, ""); // intl format, e.g. 2348012345678
// Option A (official): WhatsApp Cloud API — requires a Meta app + template
const WHATSAPP_TOKEN = Deno.env.get("WHATSAPP_TOKEN") ?? "";
const WHATSAPP_PHONE_NUMBER_ID = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID") ?? "";
// Option B (simplest): CallMeBot — free personal alerts, no Meta app needed
const CALLMEBOT_APIKEY = Deno.env.get("CALLMEBOT_APIKEY") ?? "";

const STORE_URL = Deno.env.get("STORE_URL") ?? "https://sudawatell.kanodrpc.workers.dev";

type OrderRecord = {
  id: string;
  order_code: string;
  email: string;
  customer_name: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  status: string;
  subtotal: number | string;
  discount: number | string;
  tax: number | string;
  total: number | string;
  payment_method: string;
};

type OrderItemRow = {
  id: string;
  product_id: string;
  name: string;
  storage: string;
  color: string;
  qty: number;
  unit_price: number | string;
};

type LowStockEntry = { product_id: string; stock: number; threshold: number };

type WebhookPayload = {
  type: "INSERT" | "UPDATE";
  record: OrderRecord;
  old_record: OrderRecord | null;
};

const naira = (v: number | string) =>
  "\u20a6" + Number(v).toLocaleString("en-NG", { maximumFractionDigits: 2 });

const STATUS_COPY: Record<string, { title: string; body: string }> = {
  new: {
    title: "We received your order",
    body: "Your order is in our system and waiting for payment confirmation.",
  },
  paid: {
    title: "Payment confirmed",
    body: "Payment confirmed \u2014 we're preparing your package for dispatch.",
  },
  shipped: {
    title: "Your order is on the way",
    body: "Your package has been handed to our delivery partner. You'll get a tracking link shortly.",
  },
  delivered: {
    title: "Delivered",
    body: "Your order was delivered. Enjoy your new phone! If anything looks off, reply to this email within 30 days.",
  },
  cancelled: {
    title: "Order cancelled",
    body: "Your order was cancelled. Any payment made will be refunded to the original method within 5 business days.",
  },
};

const shell = (title: string, bodyHtml: string) => `
<div style="background:#06060a;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:560px;margin:0 auto;background:#101018;border:1px solid #26263a;border-radius:16px;overflow:hidden;">
    <div style="padding:20px 28px;border-bottom:1px solid #26263a;background:linear-gradient(135deg,#5b7cfa,#a855f7);">
      <span style="color:#fff;font-weight:bold;font-size:18px;letter-spacing:1px;">SUDATELL.</span>
    </div>
    <div style="padding:28px;">
      <h1 style="color:#fff;font-size:20px;margin:0 0 12px;">${title}</h1>
      <div style="color:#b9b9cf;font-size:14px;line-height:1.6;">${bodyHtml}</div>
    </div>
    <div style="padding:16px 28px;border-top:1px solid #26263a;color:#6f6f8a;font-size:11px;">
      Sudatell \u2014 unlocked phones, delivered fast. This is an automated message.
    </div>
  </div>
</div>`;

const itemsTable = (items: OrderItemRow[]) => `
<table style="width:100%;border-collapse:collapse;margin:14px 0;">
  ${items
    .map(
      (i) => `
  <tr>
    <td style="padding:8px 0;border-bottom:1px solid #26263a;color:#e7e7f2;font-size:13px;">
      ${i.name} <span style="color:#8a8aa5;">(${i.storage}, ${i.color}) \u00d7 ${i.qty}</span>
    </td>
    <td style="padding:8px 0;border-bottom:1px solid #26263a;color:#e7e7f2;font-size:13px;text-align:right;white-space:nowrap;">
      ${naira(Number(i.unit_price) * i.qty)}
    </td>
  </tr>`
    )
    .join("")}
</table>`;

const receiptBody = (order: OrderRecord, items: OrderItemRow[]) => `
<p>Hi ${order.customer_name}, thanks for shopping with Sudatell!</p>
<p>Here is your receipt for order <strong style="color:#8ea2ff;">${order.order_code}</strong>.</p>
${itemsTable(items)}
<table style="width:100%;font-size:13px;color:#e7e7f2;">
  <tr><td style="padding:4px 0;color:#8a8aa5;">Subtotal</td><td style="text-align:right;">${naira(order.subtotal)}</td></tr>
  ${Number(order.discount) > 0 ? `<tr><td style="padding:4px 0;color:#8a8aa5;">Discount</td><td style="text-align:right;">\u2212${naira(order.discount)}</td></tr>` : ""}
  <tr><td style="padding:4px 0;color:#8a8aa5;">VAT (7.5%)</td><td style="text-align:right;">${naira(order.tax)}</td></tr>
  <tr><td style="padding:8px 0;font-weight:bold;border-top:1px solid #26263a;">Total paid</td>
      <td style="text-align:right;font-weight:bold;border-top:1px solid #26263a;">${naira(order.total)}</td></tr>
</table>
<p style="margin-top:16px;">Track this order anytime in <a href="${STORE_URL}/account" style="color:#8ea2ff;">your account</a>.</p>`;

const statusBody = (order: OrderRecord) => {
  const copy = STATUS_COPY[order.status] ?? {
    title: "Order update",
    body: `Your order status is now "${order.status}".`,
  };
  return `
<p>Hi ${order.customer_name},</p>
<p>Your order <strong style="color:#8ea2ff;">${order.order_code}</strong> (${naira(order.total)}) has a status update:</p>
<p style="background:#1a1a2a;border-radius:10px;padding:14px 16px;color:#fff;font-weight:bold;">${copy.title}</p>
<p>${copy.body}</p>
<p style="margin-top:16px;"><a href="${STORE_URL}/account" style="color:#8ea2ff;">View order status \u2192</a></p>`;
};

async function fetchItems(orderId: string): Promise<OrderItemRow[]> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/order_items?order_id=eq.${orderId}&select=id,product_id,name,storage,color,qty,unit_price`,
    {
      headers: {
        apikey: SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      },
    }
  );
  if (!res.ok) throw new Error(`Failed to fetch items: ${res.status}`);
  return res.json();
}

/** Decrements inventory for each ordered item; returns low-stock + untracked lists. */
async function decrementStock(
  items: OrderItemRow[]
): Promise<{ low: LowStockEntry[]; untracked: string[] }> {
  const payload = items
    .filter((i) => i.product_id && Number(i.qty) > 0)
    .map((i) => ({ product_id: i.product_id, qty: Number(i.qty) }));
  if (payload.length === 0) return { low: [], untracked: [] };

  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/decrement_stock`, {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`decrement_stock failed: ${res.status} ${await res.text()}`);
  const data = await res.json();
  return { low: data.low ?? [], untracked: data.untracked ?? [] };
}

// ---------- admin notifications ----------

const adminOrderBody = (order: OrderRecord, items: OrderItemRow[]) => `
<p><strong style="color:#fff;">New order ${order.order_code}</strong> \u2014 ${naira(order.total)} (${order.payment_method === "delivery" ? "pay on delivery" : "card"})</p>
${itemsTable(items)}
<table style="width:100%;font-size:13px;color:#e7e7f2;">
  <tr><td style="padding:4px 0;color:#8a8aa5;">Customer</td><td style="text-align:right;">${order.customer_name}</td></tr>
  <tr><td style="padding:4px 0;color:#8a8aa5;">Email</td><td style="text-align:right;">${order.email}</td></tr>
  ${order.phone ? `<tr><td style="padding:4px 0;color:#8a8aa5;">Phone</td><td style="text-align:right;">${order.phone}</td></tr>` : ""}
  <tr><td style="padding:4px 0;color:#8a8aa5;">Deliver to</td><td style="text-align:right;">${[order.address, order.city, order.state].filter(Boolean).join(", ")}</td></tr>
</table>
<p style="margin-top:16px;"><a href="${STORE_URL}/admin" style="color:#8ea2ff;">Open admin dashboard \u2192</a></p>`;

const adminCancelBody = (order: OrderRecord) => `
<p>Order <strong style="color:#8ea2ff;">${order.order_code}</strong> (${naira(order.total)}) has been <strong style="color:#ff6b8a;">cancelled</strong>.</p>
<p>Customer: ${order.customer_name} · ${order.email}${order.phone ? ` · ${order.phone}` : ""}</p>
<p style="margin-top:16px;"><a href="${STORE_URL}/admin" style="color:#8ea2ff;">Open admin dashboard \u2192</a></p>`;

const lowStockBlock = (items: OrderItemRow[], low: LowStockEntry[], untracked: string[]) => {
  const names = new Map(items.map((i) => [i.product_id, i.name]));
  const lines = [
    ...low.map((e) => `${names.get(e.product_id) ?? e.product_id} \u2014 only ${e.stock} left`),
    ...untracked.map((pid) => `${names.get(pid) ?? pid} \u2014 not tracked yet (sync inventory in admin)`),
  ];
  if (lines.length === 0) return "";
  return `
<div style="background:#2a1218;border:1px solid #ff6b8a;border-radius:10px;padding:12px 16px;margin-top:14px;">
  <p style="color:#ff6b8a;font-weight:bold;margin:0 0 6px;">LOW STOCK \u2014 restock soon</p>
  <ul style="color:#e7e7f2;font-size:13px;margin:0;padding-left:18px;">
    ${lines.map((l) => `<li>${l}</li>`).join("")}
  </ul>
</div>`;
};

const adminWhatsText = (
  order: OrderRecord,
  items: OrderItemRow[],
  cancelled: boolean,
  lowStock: { low: LowStockEntry[]; untracked: string[] }
) => {
  if (cancelled) {
    return `SUDATELL \u2014 order ${order.order_code} CANCELLED\n` +
      `${order.customer_name} · ${naira(order.total)}\n` +
      `Refund / restock may be needed. Dashboard: ${STORE_URL}/admin`;
  }
  const itemLine = items.map((i) => `${i.name} (${i.storage}) x${i.qty}`).join(", ");
  const names = new Map(items.map((i) => [i.product_id, i.name]));
  const lowLines = [
    ...lowStock.low.map((e) => `LOW STOCK: ${names.get(e.product_id) ?? e.product_id} \u2014 ${e.stock} left`),
    ...lowStock.untracked.map((pid) => `NOT TRACKED: ${names.get(pid) ?? pid} \u2014 sync inventory in admin`),
  ];
  return `SUDATELL \u2014 NEW ORDER ${order.order_code}\n` +
    `${order.customer_name} · ${order.phone || order.email}\n` +
    `${naira(order.total)} (${order.payment_method === "delivery" ? "pay on delivery" : "card"})\n` +
    `${itemLine}\n` +
    `Deliver to: ${[order.address, order.city, order.state].filter(Boolean).join(", ")}` +
    (lowLines.length ? `\n\n${lowLines.join("\n")}` : "");
};

async function sendWhatsApp(text: string): Promise<string> {
  if (!ADMIN_WHATSAPP) return "skipped: no ADMIN_WHATSAPP";
  if (WHATSAPP_TOKEN && WHATSAPP_PHONE_NUMBER_ID) {
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${WHATSAPP_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: ADMIN_WHATSAPP,
          type: "text",
          text: { body: text },
        }),
      }
    );
    if (!res.ok) throw new Error(`WhatsApp Cloud API error ${res.status}: ${await res.text()}`);
    return "sent via WhatsApp Cloud API";
  }
  if (CALLMEBOT_APIKEY) {
    const url =
      `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent("+" + ADMIN_WHATSAPP)}` +
      `&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(CALLMEBOT_APIKEY)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`CallMeBot error ${res.status}`);
    return "sent via CallMeBot";
  }
  return "skipped: no WhatsApp provider configured";
}

/** Admin alerts must never break the customer flow — every failure is swallowed. */
async function notifyAdmin(
  order: OrderRecord,
  items: OrderItemRow[],
  cancelled = false,
  lowStock: { low: LowStockEntry[]; untracked: string[] } = { low: [], untracked: [] }
) {
  const results: Record<string, string> = {};
  if (ADMIN_EMAIL && RESEND_API_KEY) {
    try {
      const body = cancelled
        ? adminCancelBody(order)
        : adminOrderBody(order, items) + lowStockBlock(items, lowStock.low, lowStock.untracked);
      await sendEmail(
        ADMIN_EMAIL,
        cancelled
          ? `Order ${order.order_code} cancelled \u2014 Sudatell`
          : `New order ${order.order_code} \u2014 ${naira(order.total)} · Sudatell`,
        shell(cancelled ? "Order cancelled" : "New order received!", body)
      );
      results.email = "sent";
    } catch (err) {
      console.error("admin email failed:", err);
      results.email = "failed";
    }
  }
  try {
    results.whatsapp = await sendWhatsApp(adminWhatsText(order, items, cancelled, lowStock));
  } catch (err) {
    console.error("admin whatsapp failed:", err);
    results.whatsapp = "failed";
  }
  return results;
}

async function sendEmail(to: string, subject: string, html: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: EMAIL_FROM, to, subject, html }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Resend error ${res.status}: ${text}`);
  }
}

/**
 * Claims an email slot exactly once (email_log has a unique (order_id, kind)).
 * Returns true when this invocation is the first for that event, so a database
 * webhook and a direct site call never double-send.
 */
async function claimOnce(orderId: string, kind: string): Promise<boolean> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/email_log`, {
      method: "POST",
      headers: {
        apikey: SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
        Prefer: "resolution=ignore-duplicates,return=representation",
      },
      body: JSON.stringify({ order_id: orderId, kind }),
    });
    if (!res.ok) return true; // table missing \u2192 don't block emails
    const rows = await res.json();
    return Array.isArray(rows) && rows.length > 0;
  } catch {
    return true;
  }
}

/** Accepts the pg_net webhook secret OR the project's public anon key. */
function isAuthorized(req: Request): boolean {
  if (WEBHOOK_SECRET && req.headers.get("x-webhook-secret") === WEBHOOK_SECRET) return true;
  const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const key = req.headers.get("apikey") ?? bearer;
  return ANON_KEY !== "" && key === ANON_KEY;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }
  if (!isAuthorized(req)) {
    return new Response("Forbidden", { status: 403 });
  }
  if (!RESEND_API_KEY || !SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error("Missing RESEND_API_KEY or Supabase env");
    return new Response("Email service not configured", { status: 500 });
  }

  try {
    const payload: WebhookPayload = await req.json();
    const order = payload.record;
    if (!order?.email || !order?.id) {
      return new Response(JSON.stringify({ skipped: "no record" }), { status: 200 });
    }

    if (payload.type === "INSERT") {
      if (!(await claimOnce(order.id, "receipt"))) {
        console.log(`receipt for ${order.order_code} already sent \u2014 skipping`);
        return new Response(JSON.stringify({ ok: true, skipped: "duplicate" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      const items = await fetchItems(order.id);
      await sendEmail(
        order.email,
        `Receipt \u2014 order ${order.order_code} · Sudatell`,
        shell("Thank you for your order!", receiptBody(order, items))
      );
      console.log(`receipt sent to ${order.email} for ${order.order_code}`);

      // inventory: decrement stock, collect low-stock warnings for the alert
      let lowStock: { low: LowStockEntry[]; untracked: string[] } = { low: [], untracked: [] };
      try {
        lowStock = await decrementStock(items);
        console.log(
          `stock updated for ${order.order_code}: ${lowStock.low.length} low, ${lowStock.untracked.length} untracked`
        );
      } catch (err) {
        console.error("stock decrement failed (order still recorded):", err);
      }

      if (await claimOnce(order.id, "admin-new")) {
        const admin = await notifyAdmin(order, items, false, lowStock);
        console.log(`admin notified for ${order.order_code}:`, JSON.stringify(admin));
      }
    } else if (payload.type === "UPDATE") {
      if (!payload.old_record || payload.old_record.status === order.status) {
        return new Response(JSON.stringify({ skipped: "status unchanged" }), { status: 200 });
      }
      if (await claimOnce(order.id, `status-${order.status}`)) {
        await sendEmail(
          order.email,
          `Order ${order.order_code} is now ${order.status} · Sudatell`,
          shell("Order status update", statusBody(order))
        );
        console.log(`status email sent to ${order.email} for ${order.order_code} -> ${order.status}`);
      }
      if (order.status === "cancelled" && (await claimOnce(order.id, "admin-cancel"))) {
        const admin = await notifyAdmin(order, [], true);
        console.log(`admin notified of cancellation ${order.order_code}:`, JSON.stringify(admin));
      }
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("order-emails failed:", err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
