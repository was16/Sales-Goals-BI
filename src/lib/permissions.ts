/**
 * What owners and managers can allow a seller to do. The only list of permissions in the app.
 * The values must match the seller_permission type in the database, which also has the ended ones.
 * The labels are in src/texts/permissions.ts.
 * `shows` lists other permissions whose data also appears where this one gives access.
 */
export const PERMISSION_GROUPS = [
  {
    value: "sales",
    permissions: [{ value: "record_sales" }, { value: "cancel_sales" }, { value: "return_sales" }],
  },
  {
    value: "dashboard",
    permissions: [
      { value: "view_own_progress" },
      { value: "view_company_progress" },
      { value: "view_ranking", shows: ["view_own_progress"] },
      { value: "view_charts", shows: ["view_company_progress"] },
      { value: "view_top_products", shows: ["view_company_progress"] },
    ],
  },
] as const;

export type PermissionGroup = (typeof PERMISSION_GROUPS)[number]["value"];
type AnyPermission = (typeof PERMISSION_GROUPS)[number]["permissions"][number];
export type Permission = AnyPermission["value"];
/** The ones whose page also shows data of another permission. */
export type ConflictPage = Extract<AnyPermission, { shows: unknown }>["value"];

export const ALL_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap(({ permissions }) =>
  permissions.map(({ value }) => value),
);

/** Nobody has them anymore, and the database refuses them. Old entries of the audit still do. */
export const ENDED_PERMISSIONS = ["view_goals", "view_members"] as const;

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
export type PermissionConflict = { page: ConflictPage; hidden: Permission };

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
