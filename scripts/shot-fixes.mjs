// Quick visual snapshots of the changed surfaces (local out/ build).
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:3100";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
page.setDefaultTimeout(20000);

await page.goto(`${BASE}/`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForSelector(".floaty img", { timeout: 15000 });
await page.screenshot({ path: "/tmp/render/home-hero.png", clip: { x: 0, y: 0, width: 1360, height: 760 } });

await page.goto(`${BASE}/products/iphone-16-pro-max`, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(600);
await page.screenshot({ path: "/tmp/render/product-page.png", fullPage: false });

const heroNames = await page
  .goto(`${BASE}/`, { waitUntil: "networkidle" })
  .then(() => page.locator(".floaty [aria-label^='Show ']").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label"))));
console.log("hero slides:", heroNames.join(" | "));

await browser.close();
console.log("done");
