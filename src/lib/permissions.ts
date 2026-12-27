/**
 * What owners and managers can allow a seller to do. The only list of permissions in the app.
 * The values must match the seller_permission type in the database.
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
    label: "View",
    permissions: [
      { value: "view_goals", label: "Goals" },
      { value: "view_members", label: "Members" },
    ],
  },
] as const;

export type Permission = (typeof PERMISSION_GROUPS)[number]["permissions"][number]["value"];

export const ALL_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap(({ permissions }) =>
  permissions.map(({ value }) => value),
);
