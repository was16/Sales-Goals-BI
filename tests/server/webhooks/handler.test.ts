import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@supabase/supabase-js");
vi.mock("@/server/env", () => ({
  env: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "publishable-key",
  }),
}));

import { createClient } from "@supabase/supabase-js";
import { POST } from "@/app/api/webhooks/sales/route";
import { fetchWithRefusals } from "@/server/supabase/refusal";

// Built here, so that no text in the repository looks like a real token.
const token = `sgb_${"x".repeat(43)}`;
const sale = {
  external_id: "ORDER-1042",
  seller_code: "sel_4f9a1c07be32",
  currency: "BRL",
  items: [
    { product_code: "INSTALL", price: 420 },
    { product_code: "PLAN-7M", price: 1079.9 },
  ],
};

const rpc = vi.fn();
const logged = vi.spyOn(console, "error");

/** What the database answers. */
function answer(result: { created: boolean } | { code: string; details?: string; hint?: string }) {
  const { data, error } =
    "code" in result
      ? { data: null, error: result }
      : { data: { number: 1042, sold_on: "2026-12-28", ...result }, error: null };
  rpc.mockReturnValue({ single: async () => ({ data, error }) });
}

function post(body: BodyInit | null, headers: Record<string, string> = {}) {
  return POST(
    new Request("http://localhost:3000/api/webhooks/sales", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...headers },
      body,
    }),
  );
}

async function read(response: Response) {
  return { status: response.status, body: await response.json() };
}

beforeEach(() => {
  vi.clearAllMocks();
  logged.mockImplementation(() => {});
  vi.mocked(createClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof createClient>);
  answer({ created: true });
});

describe("a valid delivery", () => {
  it("answers 201 with the number and the day", async () => {
    expect(await read(await post(JSON.stringify(sale)))).toEqual({
      status: 201,
      body: { number: 1042, day: "2026-12-28", duplicate: false },
    });
    expect(rpc.mock.calls).toEqual([["record_webhook_sale", { token, ...sale }]]);
  });

  it("answers 200 when it is a repeated one", async () => {
    answer({ created: false });
    expect(await read(await post(JSON.stringify(sale)))).toEqual({
      status: 200,
      body: { number: 1042, day: "2026-12-28", duplicate: true },
    });
  });

  it("uses a client without a session, which leaves no timer running", async () => {
    await post(JSON.stringify(sale));
    expect(createClient).toHaveBeenCalledWith("http://localhost:54321", "publishable-key", {
      global: { fetch: fetchWithRefusals },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  });
});

describe("errors of the database", () => {
  it.each([
    ["SG015", "currency", "This is not the currency of the organization."],
    ["SG016", "seller_code", "No seller of this organization has this code."],
    ["SG018", "seller_code", "This seller does not have permission to record sales."],
    ["SG019", "external_id", "Send a text from 1 to 100 characters, without control characters."],
    ["SG027", "items", "Send a list from 1 to 50 items."],
    ["SG031", "items", "The total goes up to 9999999999.99."],
  ])("%s is a 422 about %s", async (code, field, message) => {
    answer({ code });
    expect(await read(await post(JSON.stringify(sale)))).toEqual({
      status: 422,
      body: { error: "Invalid payload.", fields: { [field]: [message] } },
    });
  });

  it.each([
    [
      { code: "SG029", details: "1" },
      { "items[1].product_code": ['No product has the code "PLAN-7M".'] },
    ],
    [
      { code: "SG029", details: "0,1" },
      {
        "items[0].product_code": ['No product has the code "INSTALL".'],
        "items[1].product_code": ['No product has the code "PLAN-7M".'],
      },
    ],
    [
      { code: "SG030", details: "0" },
      { "items[0].product_code": ['The product "INSTALL" is archived.'] },
    ],
    [
      { code: "SG041", details: "1" },
      { "items[1].product_code": ['The product "PLAN-7M" is repeated.'] },
    ],
    [
      { code: "SG028", details: "1", hint: "price" },
      {
        "items[1].price": [
          "Send a number like 1499.90, greater than zero, with up to two decimals, up to 9999999999.99.",
        ],
      },
    ],
  ])("%j names the item", async (error, fields) => {
    answer(error);
    expect(await read(await post(JSON.stringify(sale)))).toEqual({
      status: 422,
      body: { error: "Invalid payload.", fields },
    });
  });

  it("SG017 is a 409", async () => {
    answer({ code: "SG017" });
    expect(await read(await post(JSON.stringify(sale)))).toEqual({
      status: 409,
      body: { error: "This external_id was already used for a different sale." },
    });
  });

  it("SG014 is a 401", async () => {
    answer({ code: "SG014" });
    const response = await post(JSON.stringify(sale));
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
    expect(await read(response)).toEqual({ status: 401, body: { error: "Invalid or revoked token." } });
  });
});

describe("the header", () => {
  it.each([
    "",
    token,
    "Bearer",
    "Bearer ",
    `Basic ${token}`,
    `Bearer ${token}x`,
    `Bearer ${token.slice(0, -1)}`,
    `Bearer ${token.slice(0, -1)}!`,
    `Bearer SGB_${"x".repeat(43)}`,
    `Bearer ${"x".repeat(47)}`,
    `Bearer ${token} ${token}`,
  ])("%j gets the same 401, without a query", async (Authorization) => {
    const response = await post(JSON.stringify(sale), { Authorization });
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
    expect(await read(response)).toEqual({ status: 401, body: { error: "Invalid or revoked token." } });
    expect(createClient).not.toHaveBeenCalled();
  });

  it("can be missing, and still gets the 401", async () => {
    const request = new Request("http://localhost:3000/api/webhooks/sales", { method: "POST" });
    expect((await POST(request)).status).toBe(401);
  });

  it.each(["bearer", "BEARER"])("accepts the word %s", async (word) => {
    const response = await post(JSON.stringify(sale), { Authorization: `${word} ${token}` });
    expect(response.status).toBe(201);
  });
});

describe("an invalid payload", () => {
  beforeEach(() => answer({ code: "SG019" }));

  it("answers 422 with every field, and only sends the token to the database", async () => {
    const payload = { ...sale, external_id: "A\u0000", items: [], date: "2026-12-01" };
    const { status, body } = await read(await post(JSON.stringify(payload)));
    expect(status).toBe(422);
    expect(body.error).toBe("Invalid payload.");
    expect(Object.keys(body.fields).sort()).toEqual(["date", "external_id", "items"]);
    expect(rpc.mock.calls).toEqual([["record_webhook_sale", { token }]]);
  });

  it("answers 422 to the payload from before the products", async () => {
    const { external_id, seller_code, currency } = sale;
    const payload = { external_id, seller_code, amount: 1499.9, currency };
    expect(await read(await post(JSON.stringify(payload)))).toEqual({
      status: 422,
      body: {
        error: "Invalid payload.",
        fields: { items: ["Send a list from 1 to 50 items."], amount: ["Unknown field."] },
      },
    });
  });

  it.each([
    ["malformed JSON", '{"external_id":'],
    ["an empty body", ""],
    ["no body", null],
    ["null", "null"],
    ["a list", JSON.stringify([sale])],
    ["text that is not UTF-8", Buffer.from(JSON.stringify({ ...sale, external_id: "café" }), "latin1")],
  ])("answers 422 without fields for %s", async (_, body) => {
    expect(await read(await post(body))).toEqual({ status: 422, body: { error: "Invalid payload." } });
    expect(rpc.mock.calls).toEqual([["record_webhook_sale", { token }]]);
  });

  it.each(["{}", "{", JSON.stringify({ ...sale, external_id: "A\u0000" })])(
    "answers 401 for %j with a revoked token",
    async (body) => {
      answer({ code: "SG014" });
      expect((await post(body)).status).toBe(401);
    },
  );
});

describe("the size of the body", () => {
  const padded = (size: number) => JSON.stringify(sale).padEnd(size);

  it("can be 10 KB", async () => {
    expect((await post(padded(10 * 1024))).status).toBe(201);
  });

  it("fits 50 items with the longest values, also with indentation", async () => {
    const item = { product_code: "x".repeat(40), price: 9_999_999_999.99 };
    const longest = { ...sale, items: Array(50).fill(item) };
    expect((await post(JSON.stringify(longest, null, 2))).status).toBe(201);
  });

  it("answers 413 above that, without asking the database about the token", async () => {
    expect(await read(await post(padded(10 * 1024 + 1)))).toEqual({
      status: 413,
      body: { error: "The body is larger than 10 KB." },
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it("answers 401 above that without a token in the right format", async () => {
    expect((await post(padded(20_000), { Authorization: "Bearer x" })).status).toBe(401);
  });

  it("stops reading at the limit, whatever Content-Length says", async () => {
    let sent = 0;
    const cancel = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1024;
        controller.enqueue(new Uint8Array(1024));
      },
      cancel,
    });
    const request = new Request("http://localhost:3000/api/webhooks/sales", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Length": "10" },
      body,
      duplex: "half",
    } as RequestInit);
    expect((await POST(request)).status).toBe(413);
    expect(cancel).toHaveBeenCalled();
    expect(sent).toBeLessThan(20 * 1024);
  });
});

describe("an unexpected error", () => {
  const unexpected = { error: "Something went wrong. Please try again." };

  function expectSafeLog() {
    expect(logged).toHaveBeenCalledOnce();
    const text = JSON.stringify(logged.mock.calls);
    for (const secret of [token, sale.external_id, sale.seller_code]) expect(text).not.toContain(secret);
    return text;
  }

  it("of the database answers 500, and logs neither the token nor the body", async () => {
    const error = {
      code: "XX000",
      message: "Database trouble",
      details: `Failing row contains (${sale.external_id}, ${sale.seller_code}, ${token}).`,
    };
    answer(error);
    expect(await read(await post(JSON.stringify(sale)))).toEqual({ status: 500, body: unexpected });
    expect(expectSafeLog()).toContain("XX000");
  });

  it("of the network does the same", async () => {
    rpc.mockImplementation(() => {
      throw new TypeError("fetch failed");
    });
    expect(await read(await post(JSON.stringify(sale)))).toEqual({ status: 500, body: unexpected });
    expect(expectSafeLog()).toContain("fetch failed");
  });
});
