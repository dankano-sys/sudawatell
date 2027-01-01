// E2E: hero carousel product links after the 404 fix.
// Uses the REAL build (out/) and the REAL Supabase data (anon key):
// the dashboard product "Kalkulata" must open at /item/?slug=kalkulata,
// static catalog phones must still open their /products/<slug>/ pages,
// and a dashboard product must survive the /cart page.
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:3100";

let failures = 0;
const check = (label, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"} - ${label}${extra ? ` (${extra})` : ""}`);
  if (!cond) failures++;
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);

try {
  // ---------- 1. hero links ----------
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[aria-label="Show Kalkulata"]', { timeout: 25000 });
  check("hero shows dashboard product 'Kalkulata' (dot nav present)", true);

  // Hero rotates ONLY hero-tagged phones: the hero-tagged dashboard product
  // (kalkulata → /item/) plus the five hero-tagged catalog phones (/products/).
  const heroNames = await page
    .locator(".floaty [aria-label^='Show ']")
    .evaluateAll((els) => els.map((e) => (e.getAttribute("aria-label") || "").replace(/^Show /, "")));
  const staticHeroes = ["iPhone 16 Pro Max", "iPhone 16", "Galaxy S25 Ultra", "Pixel 9 Pro", "Xiaomi 15"];
  check(
    "five hero-tagged catalog phones rotate in the hero",
    staticHeroes.every((n) => heroNames.includes(n)),
    heroNames.join(" | ")
  );
  check(
    "featured-only phones no longer leak into the hero",
    !heroNames.includes("OnePlus 13"),
    "OnePlus 13 absent"
  );

  const hrefs = await page
    .locator(".floaty a", { hasText: "View details" })
    .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  const kalkHref = hrefs.find((h) => h && h.includes("kalkulata"));
  check("Kalkulata hero link points to /item/?slug=kalkulata", kalkHref === "/item/?slug=kalkulata", kalkHref || "missing");
  const itemLinks = hrefs.filter((h) => h && h.startsWith("/item/?slug="));
  const staticLinks = hrefs.filter((h) => h && h.startsWith("/products/"));
  check("only the hero-tagged dashboard product is an /item/ link", itemLinks.length === 1, `${itemLinks.length} /item/ hero links`);
  check("hero-tagged catalog phones link to their static pages", staticLinks.length >= 5, `${staticLinks.length} /products/ hero links`);
  check("no hero link points to a non-existent static page", hrefs.every((h) => h && (h.startsWith("/item/?slug=") || h.startsWith("/products/"))), "ok");

  // ---------- 2. clicking the dashboard hero product does not 404 ----------
  // hero card has a continuous 'floaty' animation — force clicks are needed;
  // hover first so the auto-rotation pauses on the Kalkulata slide
  await page.hover(".floaty", { force: true }).catch(() => {});
  await page.click('[aria-label="Show Kalkulata"]', { force: true });
  await page.waitForTimeout(300);
  await page.locator('a[href="/item/?slug=kalkulata"]').first().click({ force: true });
  await page.waitForURL("**/item/?slug=kalkulata");
  await page.waitForSelector("h1", { timeout: 20000 });
  const heading = (await page.locator("h1").first().textContent()) || "";
  check("product detail page opens (no 404)", heading.includes("Kalkulata"), heading.trim());
  const body404 = (await page.locator("body").innerText()) || "";
  check("no 'page could not be found' text", !body404.includes("This page could not be found"));
  check("detail shows Add to cart", Boolean(await page.locator('button:has-text("Add to cart")').count()));

  // ---------- 3. dashboard product survives the cart page ----------
  await page.locator('button:has-text("Add to cart")').first().click();
  await page.waitForTimeout(600);
  await page.goto(BASE + "/cart", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("li img", { timeout: 20000 });
  const cartText = (await page.locator("body").innerText()) || "";
  check("cart page renders the dashboard product", cartText.includes("Kalkulata"));
  const cartLink = await page
    .locator('li a[href*="kalkulata"]')
    .first()
    .getAttribute("href")
    .catch(() => null);
  check("cart item links to /item/?slug=kalkulata", cartLink === "/item/?slug=kalkulata", cartLink || "missing");

  // ---------- 4. static product page still fine ----------
  await page.goto(BASE + "/products/iphone-16-pro-max", { waitUntil: "domcontentloaded" });
  const staticText = (await page.textContent("body")) || "";
  check("static product page still renders", staticText.includes("iPhone 16 Pro Max"));
} catch (err) {
  failures++;
  console.log("FAIL - unexpected error:", err.message);
} finally {
  await browser.close();
}

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
