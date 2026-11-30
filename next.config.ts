import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local mode (no Supabase keys) runs Postgres in-process via PGlite (WASM): load it with Node's
  // require instead of bundling it, and ship schema.sql, which it applies on first start.
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingIncludes: { "/**/*": ["./supabase/schema.sql"] },
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
};

export default nextConfig;
