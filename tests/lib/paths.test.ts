import { expect, it } from "vitest";
import { organizationHome } from "@/lib/paths";

it("opens an organization on Sales", () => {
  expect(organizationHome("1")).toBe("/org/1/sales");
});
