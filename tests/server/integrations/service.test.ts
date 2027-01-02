import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/server/auth/service");
vi.mock("@/server/supabase/server");
vi.mock("@/server/tv/service");
vi.mock("@/server/env", () => ({ env: () => ({ SITE_URL: "https://sales.example" }) }));

import { requireUser } from "@/server/auth/service";
import {
  createWebhookToken,
  getIntegrationCards,
  getIntegrations,
  revokeWebhookToken,
} from "@/server/integrations/service";
import { createClient } from "@/server/supabase/server";
import { hashToken } from "@/server/token";
import { getTvSettings } from "@/server/tv/service";
import { inEnglish } from "../problems";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const id = "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10";
const rpc = vi.fn();
let role: "owner" | "manager" | "seller";
let sellers: unknown[];
let tokens: unknown[];
let products: unknown[];
let reads: string[];
/** The calls of the query of products. */
let productCalls: [method: string, ...args: unknown[]][];

/** Resolves to the rows of the table. The first query of every call reads the role of the user. */
function query(table: string) {
  let rows = { webhook_tokens: tokens, products }[table] ?? [];
  const builder: unknown = new Proxy(
    {},
    {
      get: (_, method: string) => {
        if (method === "then") {
          return (resolve: (result: unknown) => void) => resolve({ data: rows, error: null });
        }
        return (...args: unknown[]) => {
          if (table === "products") productCalls.push([method, ...args]);
          if (method === "select") {
            const columns = String(args[0]);
            reads.push(columns);
            if (table === "memberships") {
              const organizations = { id: organizationId, name: "Aurora", currency: "BRL" };
              const own = [{ role, organizations, seller_permissions: [] }];
              rows = columns.includes("seller_codes") ? sellers : own;
            }
          }
          return builder;
        };
      },
    },
  );
  return builder;
}

beforeEach(() => {
  vi.clearAllMocks();
  role = "owner";
  sellers = [];
  tokens = [];
  products = [];
  reads = [];
  productCalls = [];
  rpc.mockResolvedValue({ data: null, error: null });
  vi.mocked(requireUser).mockResolvedValue({ id: "u1" } as Awaited<ReturnType<typeof requireUser>>);
  vi.mocked(createClient).mockResolvedValue({ rpc, from: query } as unknown as Awaited<
    ReturnType<typeof createClient>
  >);
});

describe("access", () => {
  it.each(["manager", "seller"] as const)("gives a %s the 404 page", async (other) => {
    role = other;
    await expect(getIntegrations(organizationId)).rejects.toThrow("404");
    await expect(createWebhookToken({ organizationId, label: "Store" })).rejects.toThrow("404");
    await expect(revokeWebhookToken({ organizationId, tokenId: id })).rejects.toThrow("404");
    expect(rpc).not.toHaveBeenCalled();
    expect(reads.filter((columns) => !columns.startsWith("role,"))).toEqual([]);
  });

  it("gives an owner of another organization the 404 page", async () => {
    await expect(getIntegrations(id)).rejects.toThrow("404");
    await expect(createWebhookToken({ organizationId: id, label: "Store" })).rejects.toThrow("404");
    await expect(revokeWebhookToken({ organizationId: id, tokenId: id })).rejects.toThrow("404");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("getIntegrations", () => {
  it("lists active tokens first, then the newest, with days in UTC", async () => {
    // As the database returns them, from the newest to the oldest.
    tokens = [
      { id: "4", label: "D", created_at: "2026-12-04T10:00:00+00:00", revoked_at: "2026-12-05T10:00:00+00:00" },
      { id: "3", label: "C", created_at: "2026-12-02T22:00:00-03:00", revoked_at: null },
      { id: "2", label: "B", created_at: "2026-12-02T10:00:00+00:00", revoked_at: "2026-12-09T23:30:00-03:00" },
      { id: "1", label: "A", created_at: "2026-12-01T10:00:00+00:00", revoked_at: null },
    ];
    expect((await getIntegrations(organizationId)).tokens).toEqual([
      { id: "3", label: "C", createdOn: "2026-12-03", revokedOn: null },
      { id: "1", label: "A", createdOn: "2026-12-01", revokedOn: null },
      { id: "4", label: "D", createdOn: "2026-12-04", revokedOn: "2026-12-05" },
      { id: "2", label: "B", createdOn: "2026-12-02", revokedOn: "2026-12-10" },
    ]);
  });

  it("has the address, the currency, and the sellers with their codes", async () => {
    const seller = (name: string, code: string, permissions: string[]) => ({
      id: name,
      display_name: name,
      seller_codes: { code },
      seller_permissions: permissions.map((permission) => ({ permission })),
    });
    sellers = [
      seller("Ana", "sel_a", ["view_ranking", "record_sales"]),
      seller("Bia", "sel_b", ["view_ranking"]),
    ];
    expect(await getIntegrations(organizationId)).toEqual({
      currency: "BRL",
      product: null,
      webhookUrl: "https://sales.example/api/webhooks/sales",
      tokens: [],
      sellers: [
        { id: "Ana", name: "Ana", code: "sel_a", canRecord: true },
        { id: "Bia", name: "Bia", code: "sel_b", canRecord: false },
      ],
    });
  });
});

describe("getIntegrationCards", () => {
  const tv = { showRanking: true, showCompany: true, showAmounts: false, order: "goal" } as const;
  const token = (revoked_at: string | null) => ({
    id,
    label: "Store",
    created_at: "2026-12-01T10:00:00+00:00",
    revoked_at,
  });

  beforeEach(() => {
    vi.mocked(getTvSettings).mockResolvedValue({ ...tv, linkCreatedOn: null });
  });

  it("gives a manager only TV mode, without a request about tokens", async () => {
    role = "manager";
    const cards = await getIntegrationCards(organizationId);
    expect(cards).toMatchObject({ webhook: null, tv: { isActive: false, linkCreatedOn: null } });
    expect(reads.filter((columns) => !columns.startsWith("role,"))).toEqual([]);
  });

  it("gives a seller the 404 page", async () => {
    role = "seller";
    await expect(getIntegrationCards(organizationId)).rejects.toThrow("404");
    expect(getTvSettings).not.toHaveBeenCalled();
  });

  it("the webhook is active with a token that was not revoked", async () => {
    tokens = [token(null), token(null), token("2026-12-05T10:00:00+00:00")];
    expect((await getIntegrationCards(organizationId)).webhook).toMatchObject({
      isActive: true,
      activeTokens: 2,
    });
    tokens = [token("2026-12-05T10:00:00+00:00")];
    expect((await getIntegrationCards(organizationId)).webhook).toMatchObject({
      isActive: false,
      activeTokens: 0,
    });
  });

  it("TV mode is active with a link", async () => {
    vi.mocked(getTvSettings).mockResolvedValue({ ...tv, linkCreatedOn: "2026-12-18" });
    expect((await getIntegrationCards(organizationId)).tv).toMatchObject({
      isActive: true,
      linkCreatedOn: "2026-12-18",
    });
  });
});

describe("the product of the example", () => {
  it("is the first active one by name", async () => {
    products = [{ code: "CONSULT", price: 250 }];
    expect((await getIntegrations(organizationId)).product).toEqual({ code: "CONSULT", price: 250 });
    expect(productCalls).toContainEqual(["is", "archived_at", null]);
    expect(productCalls).toContainEqual(["order", "name"]);
    expect(productCalls).toContainEqual(["limit", 1]);
  });
});

describe("createWebhookToken", () => {
  it("returns the token, and only sends its hash to the database", async () => {
    const token = await createWebhookToken({ organizationId, label: "Store system" });
    expect(token).toMatch(/^sgb_[\w-]{43}$/);
    expect(rpc.mock.calls).toEqual([
      [
        "create_webhook_token",
        { organization_id: organizationId, label: "Store system", token_hash: hashToken(token) },
      ],
    ]);
    expect(JSON.stringify(rpc.mock.calls)).not.toContain(token);
  });

  it("fails if the database refuses", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    await expect(createWebhookToken({ organizationId, label: "Store" })).rejects.toMatchObject({
      code: "42501",
    });
  });
});

describe("revokeWebhookToken", () => {
  it("calls the function", async () => {
    expect(await revokeWebhookToken({ organizationId, tokenId: id })).toEqual({});
    expect(rpc).toHaveBeenCalledWith("revoke_webhook_token", {
      organization_id: organizationId,
      token_id: id,
    });
  });

  it("explains an unknown token, and rethrows anything else", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "SG014" } });
    const { error } = await revokeWebhookToken({ organizationId, tokenId: id });
    expect(inEnglish(error)).toEqual({ message: "This token was not found." });
    rpc.mockResolvedValue({ data: null, error: { code: "XX000" } });
    await expect(revokeWebhookToken({ organizationId, tokenId: id })).rejects.toMatchObject({
      code: "XX000",
    });
  });
});
