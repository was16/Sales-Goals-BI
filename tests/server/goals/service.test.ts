import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase/server");
vi.mock("@/server/organizations/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/organizations/service")>()),
  requireManager: vi.fn(),
  listSellers: vi.fn(),
}));

import { getGoals, goalError, saveGoals } from "@/server/goals/service";
import { listSellers, requireManager } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const eqPeriod = vi.fn();
const rpc = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireManager).mockResolvedValue({
    id: organizationId,
    name: "Aurora",
    currency: "BRL",
    displayName: "Ana Souza",
    role: "manager",
    permissions: [],
  });
  vi.mocked(listSellers).mockResolvedValue([{ id: "ana", display_name: "Ana" }]);
  eqPeriod.mockResolvedValue({ data: [{ seller_id: "ana", target_amount: 400 }], error: null });
  rpc.mockImplementation(async (name: string) => ({
    data: name === "current_month" ? "2026-12-01" : null,
    error: null,
  }));
  vi.mocked(createClient).mockResolvedValue({
    rpc,
    from: () => ({ select: () => ({ eq: () => ({ eq: eqPeriod }) }) }),
  } as unknown as Awaited<ReturnType<typeof createClient>>);
});

describe("getGoals", () => {
  it.each([undefined, "", "2026-13", "1999-12", ["2026-11", "2026-10"]])(
    "opens the current month for %j",
    async (requested) => {
      const goals = await getGoals(organizationId, requested);
      expect(goals).toMatchObject({ month: "2026-12", currentMonth: "2026-12", editable: true });
      expect(eqPeriod).toHaveBeenCalledWith("period", "2026-12-01");
    },
  );

  it("is a 404 for who does not manage the organization", async () => {
    vi.mocked(requireManager).mockRejectedValue(new Error("404"));
    await expect(getGoals(organizationId, undefined)).rejects.toThrow("404");
    expect(requireManager).toHaveBeenCalledWith(organizationId);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("lists the sellers", async () => {
    const goals = await getGoals(organizationId, undefined);
    expect(goals.sellers).toEqual([{ id: "ana", name: "Ana", amount: 400, share: null }]);
  });

  it.each([
    ["2026-11", false],
    ["2026-12", true],
    ["2027-01", true],
  ])("in %s, editable is %s", async (month, editable) => {
    expect(await getGoals(organizationId, month)).toMatchObject({ month, editable });
    expect(eqPeriod).toHaveBeenCalledWith("period", `${month}-01`);
  });
});

describe("saveGoals", () => {
  const input = (...goals: { sellerId: string | null; before: number | null; after: number | null }[]) => ({
    organizationId,
    month: "2026-12",
    goals,
  });

  it("sends only the goals that changed", async () => {
    const result = await saveGoals(
      input(
        { sellerId: null, before: 10000, after: 10000 },
        { sellerId: "ana", before: 5000, after: 5001 },
        { sellerId: "bia", before: 5000, after: null },
        { sellerId: "caio", before: null, after: null },
        { sellerId: "davi", before: null, after: 999_999_999_999 },
      ),
    );
    expect(result).toEqual({});
    expect(rpc.mock.calls).toEqual([
      [
        "set_goals",
        {
          organization_id: organizationId,
          period: "2026-12-01",
          changes: [
            { seller_id: "ana", amount: 50.01 },
            { seller_id: "bia", amount: null },
            { seller_id: "davi", amount: 9999999999.99 },
          ],
        },
      ],
    ]);
  });

  it("does not call the database without changes", async () => {
    expect(await saveGoals(input({ sellerId: null, before: 1, after: 1 }))).toEqual({});
    expect(rpc).not.toHaveBeenCalled();
  });

  it("is a 404 for who does not manage the organization", async () => {
    vi.mocked(requireManager).mockRejectedValue(new Error("404"));
    await expect(saveGoals(input({ sellerId: null, before: 1, after: 2 }))).rejects.toThrow("404");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("says how much is missing", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "SG042", details: "2000.00" } });
    expect(await saveGoals(input({ sellerId: null, before: 1, after: 2 }))).toEqual({
      error:
        "The seller goals are R$2,000.00 below the company goal. Someone may have changed other goals of this month: Cancel shows the current ones.",
      isOutdated: true,
    });
  });
});

describe("goalError", () => {
  it.each([
    ["SG003", { error: "This month is closed, so its goals cannot change." }],
    ["SG004", { error: "This person is not a seller in this organization.", isOutdated: true }],
    ["SG005", { error: "Enter an amount like 50000.00, without commas." }],
  ])("translates %s", (code, result) => {
    expect(goalError({ code }, "BRL")).toEqual(result);
  });

  it("rethrows errors it does not know", () => {
    expect(() => goalError({ code: "42501" }, "BRL")).toThrow();
  });
});
