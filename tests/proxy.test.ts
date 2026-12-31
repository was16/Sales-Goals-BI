import { AsyncLocalStorage } from "node:async_hooks";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase/session");

import { config } from "@/proxy";

let runs: (path: string) => boolean;

beforeAll(async () => {
  // Next.js sets it when it starts, and the module below needs it.
  Object.assign(globalThis, { AsyncLocalStorage });
  const { unstable_doesMiddlewareMatch } = await import("next/experimental/testing/server");
  runs = (path) =>
    unstable_doesMiddlewareMatch({ config, url: new URL(path, "http://localhost:3000").toString() });
});

describe("proxy", () => {
  it("does not run for webhooks, which have no session", () => {
    expect(runs("/api/webhooks/sales")).toBe(false);
  });

  it("does not run for the icon, which also shows without a session", () => {
    expect(runs("/icon.svg")).toBe(false);
  });

  it.each([
    "/",
    "/sign-in",
    "/org/3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11/sales",
    "/org/3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11/integrations",
    "/api/other",
    "/api/webhooks-other",
    "/icon.svg/x",
    "/iconXsvg",
  ])("runs for %s", (path) => {
    expect(runs(path)).toBe(true);
  });
});
