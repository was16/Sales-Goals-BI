import type { NextConfig } from "next";

/** An address of an organization from before Settings had tabs, and the tab that it is now. */
const movedTo = (from: string, to: string) => ({
  source: `/org/:orgId/${from}`,
  destination: `/org/:orgId/settings/${to}`,
  // So that browsers do not remember it forever.
  permanent: false,
});

const nextConfig: NextConfig = {
  redirects: async () => [
    movedTo("goals", "goals"),
    movedTo("members", "members"),
    movedTo("members/:sellerId/permissions", "members"),
    movedTo("integrations", "integrations"),
  ],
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
