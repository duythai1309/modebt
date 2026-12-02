import { expect, it } from "vitest";
import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import config from "../../next.config";
it.each(["/ai", "/ai/khong-ton-tai", "/ai/customers/123"])(
  "rewrites %s to the PWA shell",
  async (path) => {
    const res = await unstable_getResponseFromNextConfig({
      url: "http://test" + path,
      nextConfig: config,
    });
    expect(res.headers.get("x-middleware-rewrite")).toBe(
      "http://test/ai/index.html",
    );
    expect(res.headers.get("cache-control")).toBe("no-cache");
  },
);
it.each([
  ["/ai/manifest.webmanifest", "no-cache"],
  ["/ai/index.html", "no-cache"],
  ["/ai/sw.js", "no-cache"],
  ["/ai/_expo/static/js/web/abc.js", "public, max-age=31536000, immutable"],
  ["/ai/assets/font.woff2", "public, max-age=31536000, immutable"],
])("preserves static file %s", async (path, cache) => {
  const res = await unstable_getResponseFromNextConfig({
    url: "http://test" + path,
    nextConfig: config,
  });
  expect(res.headers.get("x-middleware-rewrite")).toBeNull();
  expect(res.headers.get("cache-control")).toBe(cache);
});
