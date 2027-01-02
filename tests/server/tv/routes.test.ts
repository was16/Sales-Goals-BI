import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const cookie = vi.hoisted(() => ({ value: undefined as string | undefined }));
const browser = vi.hoisted(() => ({ language: "en" }));
const site = vi.hoisted(() => ({ url: "https://sales.example" }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (cookie.value === undefined ? undefined : cookie) }),
  headers: async () => new Headers({ "Accept-Language": browser.language }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
}));
vi.mock("@/server/env", () => ({
  env: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "publishable-key",
    SITE_URL: site.url,
  }),
}));
vi.mock("@/server/auth/service");
vi.mock("@/server/tv/service");
vi.mock("@/components/language", () => ({ LanguageProvider: () => null }));
vi.mock("@/app/tv/tv-screen", () => ({ TvScreen: () => null }));

import { GET as getMemberData } from "@/app/tv/[orgId]/data/route";
import { GET as getData } from "@/app/tv/data/route";
import { GET as open } from "@/app/tv/open/[token]/route";
import TvPage, { generateMetadata } from "@/app/tv/page";
import { getUser } from "@/server/auth/service";
import { getTv, getTvByLink, reportAmountsRequest } from "@/server/tv/service";
import { tv } from "./numbers";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const token = "x".repeat(43);

function request(path: string, cookieValue?: string, origin = "http://localhost:3000") {
  const headers = cookieValue === undefined ? undefined : { Cookie: `tv_token=${cookieValue}` };
  return new NextRequest(new URL(path, origin), { headers });
}

beforeEach(() => {
  vi.resetAllMocks();
  cookie.value = token;
  site.url = "https://sales.example";
  browser.language = "en";
  vi.mocked(getTvByLink).mockResolvedValue(tv);
});

describe("/tv/open/[token]", () => {
  const openLink = (value: string, origin?: string) =>
    open(request(`/tv/open/${value}`, undefined, origin), { params: Promise.resolve({ token: value }) });

  it.each([token, "nope"])("stays on the host that the TV used, with the token %s", async (value) => {
    // Next.js gives the address of the server here, also when the request had another host.
    for (const origin of ["http://localhost:3000", "http://192.0.2.10:3000", "https://tv.example"]) {
      const response = await openLink(value, origin);
      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe("/tv");
      expect(response.headers.get("referrer-policy")).toBe("no-referrer");
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("keeps the token in a cookie and goes to an address without it", async () => {
    const response = await openLink(token);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/tv");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.cookies.get("tv_token")).toEqual({
      name: "tv_token",
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/tv",
      maxAge: 34_560_000,
      expires: expect.any(Date),
    });
  });

  it("does not need https on localhost", async () => {
    site.url = "http://localhost:3000";
    expect((await openLink(token)).headers.get("set-cookie")).not.toMatch(/secure/i);
  });

  it("deletes the cookie, on the same path, for a malformed token", async () => {
    const response = await openLink("nope");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/tv");
    expect(response.headers.get("set-cookie")).toMatch(/^tv_token=;.*Path=\/tv;.*Expires=Thu, 01 Jan 1970/);
  });
});

describe("/tv/data", () => {
  it("gives the numbers and renews the cookie", async () => {
    const response = await getData(request("/tv/data", token));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(tv);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.cookies.get("tv_token")).toMatchObject({ value: token, path: "/tv", maxAge: 34_560_000 });
    expect(getTvByLink).toHaveBeenCalledWith(token);
    expect(reportAmountsRequest).not.toHaveBeenCalled();
  });

  it.each([undefined, token])("is 404 for a link that does not work, with the cookie %j", async (value) => {
    vi.mocked(getTvByLink).mockResolvedValue(null);
    const response = await getData(request("/tv/data", value));
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("reports a request for amounts, and gives the same numbers", async () => {
    const response = await getData(request("/tv/data?amounts=1", token));
    expect(vi.mocked(reportAmountsRequest).mock.calls).toEqual([[token]]);
    expect(await response.json()).toEqual(tv);
  });

  it("fails when the database does", async () => {
    vi.mocked(getTvByLink).mockRejectedValue(new Error("down"));
    await expect(getData(request("/tv/data", token))).rejects.toThrow("down");
  });
});

describe("/tv", () => {
  /** What the page gives to the provider of the language, and what is under it. */
  const provider = async (searchParams: Record<string, string> = {}) =>
    (await TvPage({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) })).props;
  const page = async (searchParams?: Record<string, string>) =>
    (await provider(searchParams)).children.props;

  it("starts with the numbers, without the token", async () => {
    const props = await page();
    expect(props).toEqual({
      first: { status: "ok", data: tv },
      dataUrl: "/tv/data",
      supabase: { url: "http://localhost:54321", key: "publishable-key" },
    });
    expect(JSON.stringify(props)).not.toContain(token);
  });

  it.each([
    ["pt-BR,pt;q=0.9", "pt-BR", "en", "Modo TV"],
    ["en-US", "en", "pt-BR", "TV mode"],
  ] as const)("follows the browser with %s, whoever is signed in", async (accept, language, choice, title) => {
    browser.language = accept;
    vi.mocked(getUser).mockResolvedValue({ id: "u1", email: "ana@example.com", language: choice });
    expect(await provider()).toMatchObject({ language, setsPage: true });
    expect((await generateMetadata()).title).toBe(title);
    expect(getUser).not.toHaveBeenCalled();
  });

  it("says when the link does not work", async () => {
    vi.mocked(getTvByLink).mockResolvedValue(null);
    expect((await page()).first).toEqual({ status: "no_access", data: null });
  });

  it("starts without numbers when the database fails, and logs why", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("down");
    vi.mocked(getTvByLink).mockRejectedValue(error);
    expect((await page()).first).toEqual({ status: "failed", data: null });
    expect(logged).toHaveBeenCalledWith(error);
    logged.mockRestore();
  });

  it("reports a request for amounts once, and goes to the address without it", async () => {
    await expect(page({ amounts: "1" })).rejects.toThrow("redirect /tv");
    expect(vi.mocked(reportAmountsRequest).mock.calls).toEqual([[token]]);
    expect(getTvByLink).not.toHaveBeenCalled();
  });
});

describe("/tv/[orgId]/data", () => {
  const get = (query = "") =>
    getMemberData(request(`/tv/${organizationId}/data${query}`), {
      params: Promise.resolve({ orgId: organizationId }),
    });

  beforeEach(() => {
    vi.mocked(getUser).mockResolvedValue({ id: "u1", email: "ana@example.com", language: null });
    vi.mocked(getTv).mockResolvedValue(tv);
  });

  it("gives the numbers of the view in the address", async () => {
    const response = await get("?order=net&amounts=1");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(tv);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(getTv).toHaveBeenCalledWith(organizationId, { order: "net", amounts: true });
    await get("?order=name");
    expect(getTv).toHaveBeenLastCalledWith(organizationId, { order: "goal", amounts: false });
  });

  it("is 503 without an answer from Auth", async () => {
    vi.mocked(getUser).mockResolvedValue(null);
    const response = await get();
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(getTv).not.toHaveBeenCalled();
  });

  it("leaves the 404 of getTv to Next.js", async () => {
    vi.mocked(getTv).mockRejectedValue(new Error("404"));
    await expect(get()).rejects.toThrow("404");
  });
});
