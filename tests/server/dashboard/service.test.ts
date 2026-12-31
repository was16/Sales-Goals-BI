import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/server/supabase/server");
vi.mock("@/server/organizations/service");

import { getDashboard } from "@/server/dashboard/service";
import { requireAnyPermission } from "@/server/organizations/service";
import { createClient } from "@/server/supabase/server";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
const rpc = vi.fn();
const defaults = { month: undefined, order: undefined, direction: undefined };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireAnyPermission).mockResolvedValue(
    {} as Awaited<ReturnType<typeof requireAnyPermission>>,
  );
  const data = {
    today: "2026-12-27",
    month: "2026-12-01",
    calendar: { weeks: [{ from: "2000-01-01", weekdays: [1, 2, 3, 4, 5] }], dates: [] },
    own: null,
    company: {
      sold: 10,
      returned: 1,
      sale_count: 2,
      return_count: 1,
      full_return_count: 1,
      goal: 100,
      net_before_today: 8,
    },
    ranking: null,
    charts: null,
    products: [{ name: "Installation", sale_count: 2, amount: 9 }],
  };
  rpc.mockResolvedValue({ data, error: null });
  vi.mocked(createClient).mockResolvedValue({ rpc } as unknown as Awaited<
    ReturnType<typeof createClient>
  >);
});

describe("getDashboard", () => {
  it("needs any of the five permissions", async () => {
    vi.mocked(requireAnyPermission).mockRejectedValue(new Error("404"));
    await expect(getDashboard(organizationId, defaults)).rejects.toThrow("404");
    expect(requireAnyPermission).toHaveBeenCalledWith(organizationId, [
      "view_own_progress",
      "view_company_progress",
      "view_ranking",
      "view_charts",
      "view_top_products",
    ]);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("returns the parts that the database sent", async () => {
    expect(await getDashboard(organizationId, defaults)).toMatchObject({
      month: "2026-12",
      currentMonth: "2026-12",
      own: null,
      company: { net: 9, percent: 9, saleCount: 1, today: { net: 1, isWorkingDay: false } },
      ranking: null,
      days: null,
      products: { byCount: [{ name: "Installation", saleCount: 2, amount: 9, share: 100 }] },
    });
  });

  it.each([
    ["2026-11", "2026-11-01"],
    [undefined, undefined],
    ["2026-13", undefined],
    ["1999-12", undefined],
    [["2026-11", "2026-10"], undefined],
  ])("for the month %j, sends %j", async (month, sent) => {
    await getDashboard(organizationId, { ...defaults, month });
    expect(rpc).toHaveBeenCalledWith("dashboard", { organization_id: organizationId, month: sent });
  });

  it.each([
    ["goal", "asc", "goal", "asc"],
    ["sales", "desc", "sales", "desc"],
    [undefined, undefined, "net", "desc"],
    ["name", "up", "net", "desc"],
    [["goal"], ["asc"], "net", "desc"],
  ])("for the order %j and the direction %j, uses %s and %s", async (order, direction, validOrder, validDirection) => {
    expect(await getDashboard(organizationId, { ...defaults, order, direction })).toMatchObject({
      order: validOrder,
      direction: validDirection,
    });
  });

  it("gives the 404 page when the permissions were just removed", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    await expect(getDashboard(organizationId, defaults)).rejects.toThrow("404");
  });

  it("throws other errors", async () => {
    const error = { code: "57014", message: "timeout" };
    rpc.mockResolvedValue({ data: null, error });
    await expect(getDashboard(organizationId, defaults)).rejects.toBe(error);
  });
});
