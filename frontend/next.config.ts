import type { NextConfig } from "next";

const BACKEND = "http://localhost:3200";

const nextConfig: NextConfig = {
  /* config options here */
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
  /**
   * Integration rewrites (workflow/tasks/photoscene-integration-001):
   * the frontend keeps calling its own same-origin /api/* paths (STS.md
   * contract), and these rewrites proxy them to the real backend on :3200.
   * External URL destinations are a supported rewrite form (see
   * node_modules/next/dist/docs/app/api-reference/config/next-config-js/
   * rewrites.md); wildcard :path* forwards multi-segment file paths.
   */
  async rewrites() {
    return [
      { source: "/api/scenes", destination: `${BACKEND}/api/scenes` },
      { source: "/api/scenes/:id", destination: `${BACKEND}/api/scenes/:id` },
      { source: "/api/files/:path*", destination: `${BACKEND}/api/files/:path*` },
    ];
  },
};

export default nextConfig;
