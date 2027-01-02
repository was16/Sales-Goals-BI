import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase/server");
vi.mock("@/server/organizations/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/organizations/service")>()),
  requireManager: vi.fn(),
}));

import { ALL_PERMISSIONS } from "@/lib/permissions";
import { requireManager } from "@/server/organizations/service";
import { getMembers } from "@/server/permissions/service";
import { createClient } from "@/server/supabase/server";

const organizationId = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
let rows: unknown[];

const member = (role: string, permissions: string[] = []) => ({
  id: role,
  display_name: `The ${role}`,
  role,
  seller_permissions: permissions.map((permission) => ({ permission })),
});

beforeEach(() => {
  vi.resetAllMocks();
  const order = () => ({ order: async () => ({ data: rows, error: null }) });
  vi.mocked(createClient).mockResolvedValue({
    from: () => ({ select: () => ({ eq: () => ({ order }) }) }),
  } as unknown as Awaited<ReturnType<typeof createClient>>);
});

describe("getMembers", () => {
  it.each([
    [member("owner"), 0],
    [member("manager"), 0],
    [member("seller"), 0],
    [member("seller", ALL_PERMISSIONS), 8],
    [member("seller", ["record_sales", "view_goals", "view_members"]), 1],
  ])("gives the role and the permissions of %j", async (row, count) => {
    rows = [row];
    const [{ id, role, permissions }] = await getMembers(organizationId);
    expect([id, role, permissions.length]).toEqual([row.role, row.role, count]);
  });

  it("gives the permissions of a seller, without the ones that ended", async () => {
    rows = [member("seller", ["view_goals", "view_charts", "record_sales"])];
    expect(await getMembers(organizationId)).toEqual([
      {
        id: "seller",
        name: "The seller",
        role: "seller",
        permissions: ["record_sales", "view_charts"],
      },
    ]);
  });

  it("is a 404 for who does not manage the organization", async () => {
    vi.mocked(requireManager).mockRejectedValue(new Error("404"));
    await expect(getMembers(organizationId)).rejects.toThrow("404");
    expect(createClient).not.toHaveBeenCalled();
  });
});
