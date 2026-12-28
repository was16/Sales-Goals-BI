import { AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getClaims = vi.hoisted(() => vi.fn());
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getClaims } }) }));
vi.mock("@/server/env", () => ({
  env: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "publishable-key",
  }),
}));

import { updateSession } from "@/server/supabase/session";

const memberTv = "/tv/3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const noAnswer = { data: null, error: new AuthRetryableFetchError("Auth is down", 0) };

async function visit(path: string) {
  const response = await updateSession(new NextRequest(new URL(path, "http://localhost:3000")));
  const location = response.headers.get("location");
  return location === null ? response.status : location.replace("http://localhost:3000", "");
}

beforeEach(() => getClaims.mockResolvedValue({ data: null, error: null }));

describe("updateSession and TV mode", () => {
  it.each(["/tv", "/tv?amounts=1", "/tv/data", "/tv/open/x", "/sign-in"])(
    "lets a signed-out visitor open %s, also without an answer from Auth",
    async (path) => {
      expect(await visit(path)).toBe(200);
      getClaims.mockResolvedValue(noAnswer);
      expect(await visit(path)).toBe(200);
    },
  );

  it.each([memberTv, `${memberTv}/data`, "/tv/open", "/tv/other", "/tvs"])(
    "sends a signed-out visitor of %s to the sign-in page",
    async (path) => {
      expect(await visit(path)).toBe(`/sign-in?next=${encodeURIComponent(path)}`);
      getClaims.mockResolvedValue({ data: null, error: new AuthSessionMissingError() });
      expect(await visit(path)).toBe(`/sign-in?next=${encodeURIComponent(path)}`);
    },
  );

  it("without an answer from Auth, only the data of a member is 503", async () => {
    getClaims.mockResolvedValue(noAnswer);
    expect(await visit(`${memberTv}/data?order=net`)).toBe(503);
    expect(await visit(memberTv)).toBe(`/sign-in?next=${encodeURIComponent(memberTv)}`);
    expect(await visit("/org/1/data")).toBe("/sign-in?next=%2Forg%2F1%2Fdata");
  });

  it("without an answer from Auth, the notices are 503 too, and signed out they are not", async () => {
    getClaims.mockResolvedValue(noAnswer);
    expect(await visit("/notices")).toBe(503);
    expect(await visit("/notices/1")).toBe("/sign-in?next=%2Fnotices%2F1");
    getClaims.mockResolvedValue({ data: null, error: new AuthSessionMissingError() });
    expect(await visit("/notices")).toBe("/sign-in?next=%2Fnotices");
  });

  it("lets a member through", async () => {
    getClaims.mockResolvedValue({ data: { claims: { sub: "u1" } }, error: null });
    expect(await visit(memberTv)).toBe(200);
    expect(await visit(`${memberTv}/data`)).toBe(200);
  });
});
