/**
 * What owners and managers can allow a seller to do. The only list of permissions in the app.
 * The values must match the seller_permission type in the database.
 * `shows` lists other permissions whose data also appears where this one gives access.
 */
export const PERMISSION_GROUPS = [
  {
    label: "Sales",
    permissions: [
      {
        value: "record_sales",
        label: "Record own sales",
        note: "Also applies to sales sent by the webhook. Without it, they are refused.",
      },
      { value: "cancel_sales", label: "Cancel own sales on the same day" },
      { value: "return_sales", label: "Return own sales" },
    ],
  },
  {
    label: "Dashboard",
    permissions: [
      {
        value: "view_own_progress",
        label: "Own progress",
        note: "Their own sales, returns and goal.",
        shows: ["view_goals"],
      },
      {
        value: "view_company_progress",
        label: "Company progress",
        note: "The company total and goal, and the sales of today.",
        shows: ["view_goals"],
      },
      {
        value: "view_ranking",
        label: "Ranking",
        note: "The goals of the team: totals and goals of every seller, also of today in TV mode.",
        shows: ["view_goals", "view_members", "view_own_progress"],
      },
      {
        value: "view_charts",
        label: "Charts",
        note: "Company sales per day, and the total against the goal.",
        shows: ["view_goals", "view_company_progress"],
      },
      {
        value: "view_top_products",
        label: "Best-selling products",
        note: "The names of the products that the company sold most, and their amounts.",
        shows: ["view_company_progress"],
      },
    ],
  },
  {
    label: "View",
    permissions: [
      { value: "view_goals", label: "Goals", shows: ["view_members"] },
      { value: "view_members", label: "Members" },
    ],
  },
] as const;

export type Permission = (typeof PERMISSION_GROUPS)[number]["permissions"][number]["value"];

export const ALL_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap(({ permissions }) =>
  permissions.map(({ value }) => value),
);

/** One for each part of the dashboard. The page exists for whoever has at least one. */
export const DASHBOARD_PERMISSIONS = [
  "view_own_progress",
  "view_company_progress",
  "view_ranking",
  "view_charts",
  "view_top_products",
] as const satisfies Permission[];

/** One for each part of TV mode. */
export const TV_PERMISSIONS = [
  "view_ranking",
  "view_company_progress",
] as const satisfies Permission[];

/** `page` is on and shows data that `hidden`, which is off, would hide. */
export type PermissionConflict = { page: Permission; hidden: Permission };

export function findConflicts(marked: readonly Permission[]): PermissionConflict[] {
  return PERMISSION_GROUPS.flatMap(({ permissions }) =>
    permissions.flatMap((permission) => {
      if (!("shows" in permission) || !marked.includes(permission.value)) return [];
      return permission.shows
        .filter((hidden) => !marked.includes(hidden))
        .map((hidden) => ({ page: permission.value, hidden }));
    }),
  );
}

/**
 * Ends the conflicts in the direction of the change that created them: turns on what the pages
 * show, or turns the pages off. This can create other conflicts.
 */
export function resolveConflicts(
  marked: readonly Permission[],
  conflicts: readonly PermissionConflict[],
  turnedOn: boolean,
): Permission[] {
  if (turnedOn) return [...new Set([...marked, ...conflicts.map(({ hidden }) => hidden)])];
  return marked.filter((permission) => !conflicts.some(({ page }) => page === permission));
}
