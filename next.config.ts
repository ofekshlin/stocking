import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    // Receipt uploads (PDF / photos) up to 8MB (SHL-112).
    serverActions: { bodySizeLimit: "9mb" },
  },
  // Bundle the local demo database (when present) so previews without Turso can copy it to /tmp.
  outputFileTracingIncludes: {
    "/*": ["./local.db"],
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
