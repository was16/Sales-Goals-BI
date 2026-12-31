import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase/server");
vi.mock("@/server/organizations/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/organizations/service")>()),
  requirePermission: vi.fn(),
  listSellers: vi.fn(),
}));

import { getGoals, goalError } from "@/server/goals/service";
import { listSellers, requirePermission } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const eqPeriod = vi.fn();

function signInAs(role: "owner" | "manager" | "seller") {
  vi.mocked(requirePermission).mockResolvedValue({
    id: organizationId,
    name: "Aurora",
    currency: "BRL",
    displayName: "Ana Souza",
    role,
    permissions: ["view_goals"],
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  signInAs("manager");
  vi.mocked(listSellers).mockResolvedValue([{ id: "ana", display_name: "Ana" }]);
  eqPeriod.mockResolvedValue({ data: [{ seller_id: "ana", target_amount: 400 }], error: null });
  vi.mocked(createClient).mockResolvedValue({
    rpc: vi.fn().mockResolvedValue({ data: "2026-12-01", error: null }),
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

  it("needs the permission to view goals", async () => {
    vi.mocked(requirePermission).mockRejectedValue(new Error("404"));
    await expect(getGoals(organizationId, undefined)).rejects.toThrow("404");
    expect(requirePermission).toHaveBeenCalledWith(organizationId, "view_goals");
    expect(createClient).not.toHaveBeenCalled();
  });

  it("lists the sellers", async () => {
    const goals = await getGoals(organizationId, undefined);
    expect(goals.sellers).toEqual([{ id: "ana", name: "Ana", amount: 400 }]);
  });

  it.each([
    ["owner", "2026-12", true],
    ["manager", "2027-01", true],
    ["manager", "2026-11", false],
    ["seller", "2026-12", false],
    ["seller", "2027-01", false],
  ] as const)("for a %s in %s, editable is %s", async (role, month, editable) => {
    signInAs(role);
    expect(await getGoals(organizationId, month)).toMatchObject({ month, editable });
    expect(eqPeriod).toHaveBeenCalledWith("period", `${month}-01`);
  });
});

describe("goalError", () => {
  it.each([
    ["SG003", "This month is closed, so its goals cannot change."],
    ["SG004", "This person is not a seller in this organization."],
    ["SG005", "Enter an amount like 50000.00, without commas."],
  ])("translates %s", (code, message) => {
    expect(goalError({ code })).toBe(message);
  });

  it("rethrows errors it does not know", () => {
    expect(() => goalError({ code: "42501" })).toThrow();
  });
});
