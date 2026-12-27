/**
 * Base path helper for GitHub Pages project sites.
 *
 * On https://<user>.github.io/<repo>/ the site is served under /<repo>/,
 * so every absolute asset path must be prefixed. Set
 * NEXT_PUBLIC_BASE_PATH="/<repo>" at build time (the deploy workflow does
 * this automatically); leave it empty for local dev and custom domains.
 *
 * Next.js automatically prefixes <Link> and router URLs with basePath,
 * but plain <img src="/images/..."> needs this helper.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function asset(path: string): string {
  if (!path.startsWith("/")) return path;
  return BASE_PATH + path;
}
