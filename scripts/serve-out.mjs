// Tiny static server for out/ that mirrors GitHub Pages clean URLs.
// /item/?slug=x  ->  out/item/index.html (query preserved)
// /products/foo  ->  out/products/foo/index.html
import http from "http";
import { existsSync, readFileSync, statSync } from "fs";
import { join, extname } from "path";

const ROOT = join(process.cwd(), "out");
const PORT = 3100;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".json": "application/json",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
};

function resolveFile(pathname) {
  const clean = decodeURIComponent(pathname.split("?")[0]);
  const candidates = [];
  if (clean.endsWith("/")) {
    candidates.push(join(ROOT, clean, "index.html"));
  } else {
    candidates.push(join(ROOT, clean)); // exact asset
    candidates.push(join(ROOT, clean, "index.html")); // clean URL dir page
    candidates.push(join(ROOT, clean + ".html")); // .html page
  }
  for (const f of candidates) {
    try {
      if (existsSync(f) && statSync(f).isFile()) return f;
    } catch {}
  }
  return join(ROOT, "404.html");
}

http
  .createServer((req, res) => {
    const file = resolveFile(req.url || "/");
    const ext = extname(file);
    try {
      const body = readFileSync(file);
      res.writeHead(ext === ".html" && file.endsWith("404.html") ? 404 : 200, {
        "Content-Type": TYPES[ext] || "application/octet-stream",
      });
      res.end(body);
    } catch {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
    }
  })
  .listen(PORT, () => console.log(`serving out/ on http://127.0.0.1:${PORT}`));
