import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname } from "node:path";
const root = resolve(process.argv[2] || "dist");
const base = process.argv[4] || "";
const port = Number(process.argv[3] || 8082);
const mime = {
  ".js": "text/javascript",
  ".html": "text/html",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};
createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    if (base && pathname === "/") {
      res.writeHead(302, { Location: base + "/" }); res.end(); return;
    }
    if (base && pathname !== base && !pathname.startsWith(base + "/")) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const path = resolve(root, "." + pathname.slice(base.length));
    if (path !== root && !path.startsWith(root + "/")) {
      res.writeHead(403);
      res.end();
      return;
    }
    const ext = extname(path);
    const file = ext ? path : resolve(root, "index.html");
    const body = await readFile(file);
    res.writeHead(200, {
      "Content-Type": mime[extname(file)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}).listen(port, "127.0.0.1", () =>
  console.log(`Expo web export: http://127.0.0.1:${port}`),
);
