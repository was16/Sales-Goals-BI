import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWithRefusals } from "@/server/supabase/refusal";

const url = "http://localhost:54321";
const answerWith = (response: Response) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
const supabase = () =>
  createClient(url, "key", {
    global: { fetch: fetchWithRefusals },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

const refusal = (body: string | null, status = 403) =>
  new Response(body, {
    status,
    headers: { "content-type": "application/json", "x-refusal": "42501" },
  });

afterEach(() => vi.unstubAllGlobals());

describe("a refusal", () => {
  // What each kind of function, and a direct write, answers without rows.
  it.each([
    ["null", "null"],
    ["empty", ""],
    ["missing", null],
    ["no rows", "[]"],
    ["a row of nulls", '[{"name":null,"email":null}]'],
  ])("is an error with its code, when the body is %s", async (_, body) => {
    answerWith(refusal(body));
    const { data, error, status } = await supabase().rpc("set_currency");
    expect({ data, status }).toEqual({ data: null, status: 403 });
    expect(error).toMatchObject({ code: "42501", message: "refused", details: null, hint: null });

    answerWith(refusal(body));
    const row = await supabase().rpc("get_company_details").single();
    expect(row.error).toMatchObject({ code: "42501" });
  });

  it("has the code of the header", async () => {
    answerWith(new Response("null", { status: 403, headers: { "x-refusal": "SG008" } }));
    expect((await supabase().rpc("cancel_sale")).error).toMatchObject({ code: "SG008" });
  });
});

describe("any other answer", () => {
  it.each([
    ["rows", 200, '[{"id":1}]'],
    ["an exception", 403, '{"code":"42501","message":"permission denied"}'],
    ["a refusal of Kong, without JSON", 403, "forbidden"],
  ])("passes untouched: %s", async (_, status, body) => {
    const response = new Response(body, { status });
    answerWith(response);
    expect(await fetchWithRefusals(url)).toBe(response);
    expect(await response.text()).toBe(body);
  });

  it("is asked with the same arguments", async () => {
    answerWith(new Response(null, { status: 204 }));
    const init = { method: "POST", body: "{}" };
    await fetchWithRefusals(url, init);
    expect(fetch).toHaveBeenCalledWith(url, init);
  });
});
