import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    // These need the local database: npm run test:parity.
    exclude: ["tests/db/**"],
  },
  resolve: {
    alias: {
      "@": path("./src"),
      // The real module throws outside of a React Server Components build.
      "server-only": path("./node_modules/server-only/empty.js"),
    },
  },
});
