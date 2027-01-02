import { expect, it } from "vitest";
import nextConfig from "../next.config";

it("sends the old addresses to the tabs of Settings, and not forever", async () => {
  expect(await nextConfig.redirects?.()).toEqual(
    [
      ["/org/:orgId/goals", "/org/:orgId/settings/goals"],
      ["/org/:orgId/members", "/org/:orgId/settings/members"],
      ["/org/:orgId/members/:sellerId/permissions", "/org/:orgId/settings/members"],
      ["/org/:orgId/integrations", "/org/:orgId/settings/integrations"],
    ].map(([source, destination]) => ({ source, destination, permanent: false })),
  );
});
