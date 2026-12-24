import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle for the production Docker image (see Dockerfile).
  output: "standalone",
  experimental: {
    agentUpgrade: "security",
  },
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  images: {
    // Signed pictures from Supabase Storage, resized for lists (components/ui/thumb.tsx).
    remotePatterns: [{ protocol: "https", hostname: "**.supabase.co", pathname: "/storage/v1/object/sign/**" }],
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        // Rewriting module files as plain CSS discards their scoped class exports.
        condition: { not: { path: "*.module.css" } },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
