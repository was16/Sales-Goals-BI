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
    [member("owner"), "Everything"],
    [member("manager"), "Everything, except invitations and the webhook"],
    [member("seller"), "0 of 8 permissions"],
    [member("seller", ALL_PERMISSIONS), "8 of 8 permissions"],
    [member("seller", ["record_sales", "view_goals", "view_members"]), "1 of 8 permissions"],
  ])("says the access of %j", async (row, access) => {
    rows = [row];
    expect(await getMembers(organizationId)).toMatchObject([{ id: row.role, role: row.role, access }]);
  });

  it("gives the permissions of a seller, without the ones that ended", async () => {
    rows = [member("seller", ["view_goals", "view_charts", "record_sales"])];
    expect(await getMembers(organizationId)).toEqual([
      {
        id: "seller",
        name: "The seller",
        role: "seller",
        permissions: ["record_sales", "view_charts"],
        access: "2 of 8 permissions",
      },
    ]);
  });

  it("is a 404 for who does not manage the organization", async () => {
    vi.mocked(requireManager).mockRejectedValue(new Error("404"));
    await expect(getMembers(organizationId)).rejects.toThrow("404");
    expect(createClient).not.toHaveBeenCalled();
  });
});
