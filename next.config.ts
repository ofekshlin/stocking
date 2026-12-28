import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    // Receipt uploads (PDF / photos) up to 8MB (SHL-112).
    serverActions: { bodySizeLimit: "9mb" },
  },
  // Bundle the demo database (built by scripts/build-demo-db.mjs during `pnpm build`) and the local
  // database (when present) so deployments without Turso can copy one of them to /tmp.
  outputFileTracingIncludes: {
    "/*": ["./demo.db", "./local.db"],
  },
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
