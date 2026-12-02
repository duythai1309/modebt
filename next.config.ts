import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Landing page (static HTML in public/landing) is served at the site root; the app lives under /so.
  async rewrites() {
    return {
      beforeFiles: [{ source: "/", destination: "/landing/index.html" }],
      afterFiles: [],
      fallback: [
        { source: "/ai", destination: "/ai/index.html" },
        {
          source: "/ai/:path((?!_expo(?:/|$)|assets(?:/|$)|.*\\.).*)",
          destination: "/ai/index.html",
        },
      ],
    };
  },
  async headers() {
    return [
      {
        source: "/ai/:path*",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
      ...["/ai/_expo/:path*", "/ai/assets/:path*"].map((source) => ({
        source,
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      })),
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
