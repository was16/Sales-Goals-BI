import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Also covers the answer of notFound(), which cannot set headers.
  headers: async () => [
    {
      source: "/tv/:orgId/data",
      headers: [{ key: "Cache-Control", value: "no-store" }],
    },
  ],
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
