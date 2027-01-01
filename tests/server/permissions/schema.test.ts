import { describe, expect, it } from "vitest";
import { permissionsFormSchema } from "@/server/permissions/schema";

const ids = {
  organizationId: "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11",
  sellerId: "7b0e4c52-51b5-4f0a-8f3c-2d8f3b6f4a10",
};

describe("permissionsFormSchema", () => {
  it("turns the marked checkboxes into permissions", () => {
    expect(permissionsFormSchema.parse({ ...ids, view_ranking: "on", record_sales: "on" })).toEqual({
      ...ids,
      permissions: ["record_sales", "view_ranking"],
    });
  });

  it("knows the parts of the dashboard", () => {
    const marks = { view_charts: "on", view_own_progress: "on" };
    expect(permissionsFormSchema.parse({ ...ids, ...marks })).toEqual({
      ...ids,
      permissions: ["view_own_progress", "view_charts"],
    });
  });

  it("accepts a form without marks", () => {
    expect(permissionsFormSchema.parse(ids)).toEqual({ ...ids, permissions: [] });
  });

  it("ignores unknown fields, and the permissions that ended", () => {
    const marks = { set_goals: "on", view_goals: "on", view_members: "on" };
    expect(permissionsFormSchema.parse({ ...ids, ...marks })).toEqual({
      ...ids,
      permissions: [],
    });
  });

  it.each([{ sellerId: "1" }, { organizationId: "1" }, { view_ranking: "yes" }])(
    "rejects %j",
    (change) => {
      expect(permissionsFormSchema.safeParse({ ...ids, ...change }).success).toBe(false);
    },
  );
});
