import { defineConfig } from "vitest/config";
import base from "./vitest.config.mjs";

/** The tests that compare the app with the local database, which must be running. */
export default defineConfig({
  ...base,
  test: { include: ["tests/db/**/*.test.ts"], testTimeout: 120_000, hookTimeout: 120_000 },
});
