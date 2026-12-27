/** Where an organization opens. Sales is the only page that every member can always see. */
export function organizationHome(organizationId: string) {
  return `/org/${organizationId}/sales`;
}
