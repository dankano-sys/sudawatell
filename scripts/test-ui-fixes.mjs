// E2E: UI fixes verification (all Supabase calls mocked — nothing touches the
// real database):
//  1. Native <select> dropdowns render dark (color-scheme + option colors)
//     on the public catalog page and in the admin product form.
//  2. The admin product form shows a manual price input per storage option
//     and the save payload carries storage_prices.
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:3100";
const REF = "hvjxdjzulfkdlqqexhek";
const ADMIN_ID = "00000000-0000-0000-0000-000000000001";

let failures = 0;
const check = (label, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"} - ${label}${extra ? ` (${extra})` : ""}`);
  if (!cond) failures++;
};
const json = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

const insertedProducts = [];

async function setupRoutes(ctx) {
  await ctx.route(`**${REF}.supabase.co/rest/v1/products**`, (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const payload = JSON.parse(req.postData() || "{}");
      insertedProducts.push({ ...payload, id: `test-row-${insertedProducts.length + 1}` });
      const accept = req.headers()["accept"] || "";
      const body = accept.includes("vnd.pgrst.object")
        ? { id: `test-row-${insertedProducts.length}` }
        : [{ id: `test-row-${insertedProducts.length}` }];
      return route.fulfill(json(body, 201));
    }
    const q = new URL(req.url()).search;
    if (q.includes("select=id,slug")) {
      return route.fulfill(json(insertedProducts.map((r) => ({ id: r.id, slug: r.slug }))));
    }
    return route.fulfill(json([...insertedProducts].reverse())); // newest first
  });
  await ctx.route(`**${REF}.supabase.co/rest/v1/product_stock**`, (route) => route.fulfill(json([])));
  await ctx.route(`**${REF}.supabase.co/rest/v1/admins**`, (route) => {
    const accept = route.request().headers()["accept"] || "";
    const body = accept.includes("vnd.pgrst.object") ? { user_id: ADMIN_ID } : [{ user_id: ADMIN_ID }];
    return route.fulfill(json(body));
  });
  await ctx.route(`**${REF}.supabase.co/rest/v1/orders**`, (route) => route.fulfill(json([])));
  await ctx.route(`**${REF}.supabase.co/rest/v1/subscribers**`, (route) => route.fulfill(json([])));
  await ctx.route(`**${REF}.supabase.co/rest/v1/email_log**`, (route) => route.fulfill(json([])));
  await ctx.route(`**${REF}.supabase.co/functions/v1/**`, (route) => route.fulfill(json({})));
  await ctx.route(`**${REF}.supabase.co/storage/v1/object/product-images/**`, (route) =>
    route.fulfill(json({ Key: "products/test.png" }, 200))
  );
}

const session = {
  access_token:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDEiLCJyb2xlIjoiYXV0aGVudGljYXRlZCJ9.local-signature",
  token_type: "bearer",
  expires_in: 60 * 60 * 24 * 30,
  expires_at: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
  refresh_token: "fake-refresh",
  user: {
    id: ADMIN_ID,
    aud: "authenticated",
    role: "authenticated",
    email: "admin@sudatell.test",
    email_confirmed_at: "2026-01-01T00:00:00Z",
    phone: "",
    confirmed_at: "2026-01-01T00:00:00Z",
    last_sign_in_at: "2026-01-01T00:00:00Z",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { full_name: "Admin Tester" },
    identities: [],
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  },
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
await setupRoutes(ctx);
await ctx.addInitScript(([token, s]) => {
  localStorage.setItem(`sb-${token}-auth-token`, JSON.stringify(s));
}, [REF, session]);

const page = await ctx.newPage();
page.on("pageerror", (e) => { failures++; console.log("PAGEERROR:", e.message); });
page.setDefaultTimeout(20000);

// ---------- 1. public catalog page: sort dropdown is dark ----------
await page.goto(`${BASE}/products/`, { waitUntil: "domcontentloaded" });
const sort = page.locator("select").first();
await sort.waitFor();
const sortScheme = await sort.evaluate((el) => getComputedStyle(el).colorScheme);
check("catalog: sort select uses dark color scheme", /dark/i.test(sortScheme), sortScheme);
const optStyle = await page
  .locator("select option")
  .first()
  .evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color }));
check(
  "catalog: option list is dark bg + light text",
  optStyle.bg === "rgb(23, 23, 31)" && optStyle.fg === "rgb(244, 244, 247)",
  JSON.stringify(optStyle)
);

// ---------- 2. admin product form: dropdowns + storage price inputs ----------
await page.goto(`${BASE}/admin/`, { waitUntil: "domcontentloaded" });
await page.getByText("Store dashboard").waitFor();
await page.getByRole("button", { name: "inventory" }).click();
await page.getByText("No dashboard products yet").waitFor();
check("admin: inventory tab opens with mocked empty products", true);

await page.getByRole("button", { name: "+ Add product" }).click();
await page.getByText("Product name *").waitFor();

// dropdown styling inside the admin form (Badge select is the first one)
const badgeSelect = page.locator("form select").first();
const badgeScheme = await badgeSelect.evaluate((el) => getComputedStyle(el).colorScheme);
check("admin: badge select uses dark color scheme", /dark/i.test(badgeScheme), badgeScheme);
const adminOpt = await page
  .locator("form select option")
  .first()
  .evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(el).color }));
check(
  "admin: option list is dark bg + light text",
  adminOpt.bg === "rgb(23, 23, 31)" && adminOpt.fg === "rgb(244, 244, 247)",
  JSON.stringify(adminOpt)
);
const selectCount = await page.locator("form select").count();
check("admin: badge/category/condition dropdowns all present", selectCount >= 3, `${selectCount} selects`);

// storage price inputs appear per storage option
await page.getByPlaceholder("128GB, 256GB, 512GB").fill("128GB, 256GB, 512GB");
await page.locator('input[placeholder="Auto"]').first().waitFor();
let priceInputs = await page.locator('input[placeholder="Auto"]').count();
check("storage price inputs appear for each option", priceInputs === 3, `${priceInputs} inputs`);
const hint = await page.getByText("Leave a price blank to keep the automatic storage pricing").count();
check("auto-pricing hint shown", hint === 1);

// fill manual price for 256GB + minimum required fields + hero tag
await page.locator('input[placeholder="Auto"]').nth(1).fill("620000");
await page.getByPlaceholder("iPhone 17 Pro").fill("Test Phone X");
await page.getByPlaceholder("899500").fill("500000");
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64"
);
await page.locator('input[type="file"]').setInputFiles([{ name: "test.png", mimeType: "image/png", buffer: png }]);
await page.getByRole("checkbox", { name: /Hero carousel/ }).check();
await page.getByRole("button", { name: "Publish product" }).click();
await page.getByText("Saved ✓").waitFor({ timeout: 20000 });
check("admin: product saved with mocked backend", true);

const payload = insertedProducts[0];
check(
  "save payload carries manual storage_prices",
  payload?.storage_prices && payload.storage_prices["256GB"] === 620000 && payload.storage_prices["128GB"] === undefined && payload.storage_prices["512GB"] === undefined,
  JSON.stringify(payload?.storage_prices)
);
check(
  "save payload sections include hero (only tagged sections)",
  Array.isArray(payload?.sections) && payload.sections.includes("hero") && !payload.sections.includes("featured"),
  JSON.stringify(payload?.sections)
);

// ---------- 3. featured-only save does NOT show a hero chip ----------
await page.getByRole("button", { name: "+ Add product" }).click();
await page.getByText("Product name *").waitFor();
await page.getByPlaceholder("iPhone 17 Pro").fill("Featured Only Phone");
await page.getByPlaceholder("899500").fill("300000");
await page.locator('input[type="file"]').setInputFiles([{ name: "t.png", mimeType: "image/png", buffer: png }]);
await page.getByRole("checkbox", { name: /Featured this week/ }).check();
await page.getByRole("button", { name: "Publish product" }).click();
await page.getByText("Saved ✓").waitFor({ timeout: 20000 });
const rowText = await page.locator("tr", { hasText: "Featured Only Phone" }).first().innerText();
check(
  "featured-only product shows no fake hero chip in the sections column",
  !/hero/i.test(rowText) && /featured/i.test(rowText),
  rowText.replace(/\s+/g, " ").slice(0, 120)
);

await page.screenshot({ path: "/tmp/render/admin-form.png", fullPage: false }).catch(() => {});
await browser.close();

console.log(failures === 0 ? "\nALL UI-FIX CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
