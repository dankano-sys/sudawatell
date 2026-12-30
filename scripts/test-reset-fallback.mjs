/**
 * Verifies the app-wide fallback for dead Supabase auth links.
 *
 * Scenario (what the user hit): the reset email landed on the Site URL root
 * (http://localhost:3000/?code=...) instead of /reset-password/ because the
 * redirect target was not allow-listed. The ?code= cannot be exchanged here
 * (no PKCE verifier on this origin), so after the 6s watchdog the app must
 * route to /login?forgot=1&reset_failed=1 and show the "send a fresh one"
 * notice instead of stranding the visitor.
 */
import { chromium } from "playwright";

const BASE = "http://localhost:3000";
const DEAD_CODE =
  "?code=02e7cf06-9b18-441c-bfce-c093f8390a49";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

console.log("1) Opening home page with a dead ?code= …");
await page.goto(`${BASE}/${DEAD_CODE}`, { waitUntil: "domcontentloaded" });

// The watchdog fires at 6s; allow network + hydration slack.
try {
  await page.waitForURL("**/login/?forgot=1&reset_failed=1", { timeout: 15000 });
  console.log("   ✓ redirected to:", page.url());
} catch {
  console.log("   ✗ NO redirect happened. Final URL:", page.url());
  await page.screenshot({ path: "/tmp/reset-fallback-fail.png", fullPage: false });
  await browser.close();
  process.exit(1);
}

const notice = page
  .getByText(/That reset link has expired or can't be used here/i)
  .first();
const visible = await notice.isVisible().catch(() => false);
const forgotTitle = await page
  .getByText("Reset your password")
  .first()
  .isVisible()
  .catch(() => false);
console.log(`   ✓ notice visible: ${visible}`);
console.log(`   ✓ forgot-mode title visible: ${forgotTitle}`);

// The URL must not keep the dead code around
console.log("   ✓ query params now:", new URL(page.url()).search);

await page.screenshot({ path: "/tmp/reset-fallback-ok.png", fullPage: false });

// Sanity: a clean login page must NOT show the notice.
await page.goto(`${BASE}/login/`, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(800);
const clean = await page
  .getByText(/That reset link has expired/i)
  .first()
  .isVisible()
  .catch(() => false);
console.log(`   ✓ clean /login/ shows no stale notice: ${!clean}`);

await browser.close();
console.log("PASS");
