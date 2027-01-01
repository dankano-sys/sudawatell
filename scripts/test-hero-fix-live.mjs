// LIVE E2E: hero 404 fix on https://dankano-sys.github.io/sudawatell/
// Read-only + localStorage cart only — nothing is written to Supabase.
import { chromium } from "playwright";

const BASE = "https://dankano-sys.github.io/sudawatell";
const P = "/sudawatell"; // basePath prefix on Pages

let failures = 0;
const check = (label, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"} - ${label}${extra ? ` (${extra})` : ""}`);
  if (!cond) failures++;
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
page.setDefaultTimeout(30000);

try {
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[aria-label="Show Kalkulata"]', { timeout: 30000 });
  check("live hero shows dashboard product 'Kalkulata'", true);

  // Hero rotates ONLY hero-tagged phones: the hero-tagged dashboard product
  // (kalkulata → /item/) plus the five hero-tagged catalog phones (/products/).
  const heroNames = await page
    .locator(".floaty [aria-label^='Show ']")
    .evaluateAll((els) => els.map((e) => (e.getAttribute("aria-label") || "").replace(/^Show /, "")));
  const staticHeroes = ["iPhone 16 Pro Max", "iPhone 16", "Galaxy S25 Ultra", "Pixel 9 Pro", "Xiaomi 15"];
  check(
    "live: five hero-tagged catalog phones rotate in the hero",
    staticHeroes.every((n) => heroNames.includes(n)),
    heroNames.join(" | ")
  );
  check(
    "live: featured-only phones no longer leak into the hero",
    !heroNames.includes("OnePlus 13"),
    "OnePlus 13 absent"
  );

  const hrefs = await page
    .locator(".floaty a", { hasText: "View details" })
    .evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  const kalk = hrefs.find((h) => h && h.includes("kalkulata"));
  check("Kalkulata hero link → /item/?slug=kalkulata", kalk === `${P}/item/?slug=kalkulata`, kalk || "missing");
  const itemLinks = hrefs.filter((h) => h && h.includes("/item/?slug="));
  const staticLinks = hrefs.filter((h) => h && h.includes("/products/"));
  check("only the hero-tagged dashboard product is an /item/ link", itemLinks.length === 1, `${itemLinks.length} /item/ links`);
  check("hero-tagged catalog phones link to static pages", staticLinks.length >= 5, `${staticLinks.length} /products/ links`);

  await page.hover(".floaty", { force: true }).catch(() => {});
  await page.click('[aria-label="Show Kalkulata"]', { force: true });
  await page.waitForTimeout(300);
  await page.locator(`a[href="${P}/item/?slug=kalkulata"]`).first().click({ force: true });
  await page.waitForURL(`**${P}/item/?slug=kalkulata`);
  await page.waitForSelector("h1", { timeout: 25000 });
  const heading = (await page.locator("h1").first().textContent()) || "";
  check("live product page opens (no 404)", heading.includes("Kalkulata"), heading.trim());
  const body = (await page.locator("body").innerText()) || "";
  check("no 'page could not be found' on live", !body.includes("This page could not be found"));
  check("live detail shows Add to cart", (await page.locator('button:has-text("Add to cart")').count()) > 0);
} catch (err) {
  failures++;
  console.log("FAIL - unexpected error:", err.message);
} finally {
  await browser.close();
}

console.log(failures === 0 ? "\nALL LIVE CHECKS PASSED" : `\n${failures} LIVE CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
