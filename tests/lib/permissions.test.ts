import { describe, expect, it } from "vitest";
import {
  ALL_PERMISSIONS,
  DASHBOARD_PERMISSIONS,
  ENDED_PERMISSIONS,
  findConflicts,
  PERMISSION_GROUPS,
  resolveConflicts,
  type Permission,
} from "@/lib/permissions";

const pairs = (marked: readonly Permission[]) =>
  findConflicts(marked).map(({ page, hidden }) => `${page} > ${hidden}`);

/** The conflicts that a change creates, as in the form. */
const createdBy = (before: readonly Permission[], after: readonly Permission[]) =>
  findConflicts(after).filter(
    ({ page, hidden }) => !pairs(before).includes(`${page} > ${hidden}`),
  );

it("has one permission for each part of the dashboard, in the Dashboard group", () => {
  const group = PERMISSION_GROUPS.find(({ label }) => label === "Dashboard");
  expect(group?.permissions.map(({ value }) => value)).toEqual(DASHBOARD_PERMISSIONS);
});

it("has eight permissions, in the groups Sales and Dashboard", () => {
  expect(PERMISSION_GROUPS.map(({ label }) => label)).toEqual(["Sales", "Dashboard"]);
  expect(ALL_PERMISSIONS).toHaveLength(8);
});

it("keeps the ended ones only for old entries of the audit", () => {
  expect(ENDED_PERMISSIONS.map(({ value }) => value)).toEqual(["view_goals", "view_members"]);
  for (const { value } of ENDED_PERMISSIONS) expect(ALL_PERMISSIONS).not.toContain(value);
});

describe("findConflicts", () => {
  it.each([
    ["view_own_progress", []],
    ["view_company_progress", []],
    ["view_ranking", ["view_own_progress"]],
    ["view_charts", ["view_company_progress"]],
    ["view_top_products", ["view_company_progress"]],
    ["record_sales", []],
    ["cancel_sales", []],
    ["return_sales", []],
  ] as const)("%s alone shows what %j hide", (page, hidden) => {
    expect(findConflicts([page])).toEqual(hidden.map((permission) => ({ page, hidden: permission })));
  });

  it("finds nothing with everything on or off", () => {
    expect(findConflicts(ALL_PERMISSIONS)).toEqual([]);
    expect(findConflicts([])).toEqual([]);
  });
});

describe("resolveConflicts", () => {
  const permissions = PERMISSION_GROUPS.filter(({ label }) => label !== "Sales").flatMap((group) =>
    group.permissions.map(({ value }) => value),
  );

  it("ends the conflicts of the pop-up after any single change", () => {
    expect(permissions).toHaveLength(5);
    for (let bits = 0; bits < 32; bits++) {
      const before = permissions.filter((_, index) => bits & (1 << index));
      for (const permission of permissions) {
        const turnedOn = !before.includes(permission);
        const after = turnedOn
          ? [...before, permission]
          : before.filter((other) => other !== permission);
        const created = createdBy(before, after);
        const left = pairs(resolveConflicts(after, created, turnedOn));
        for (const { page, hidden } of created) expect(left).not.toContain(`${page} > ${hidden}`);
      }
    }
  });

  it("turns on what the page shows, without repeated values", () => {
    const pages = ["view_charts", "view_top_products"] as const;
    expect(resolveConflicts(pages, findConflicts(pages), true)).toEqual([
      "view_charts",
      "view_top_products",
      "view_company_progress",
    ]);
  });

  it("does not go further than the conflicts of the pop-up", () => {
    const after = ALL_PERMISSIONS.filter((permission) => permission !== "view_company_progress");
    const created = createdBy(ALL_PERMISSIONS, after);
    const accepted = resolveConflicts(after, created, false);
    expect(ALL_PERMISSIONS.filter((permission) => !accepted.includes(permission))).toEqual([
      "view_company_progress",
      "view_charts",
      "view_top_products",
    ]);
    expect(pairs(accepted)).toEqual([]);
  });
});
