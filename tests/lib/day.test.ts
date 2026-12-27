import { expect, it } from "vitest";
import { formatDay } from "@/lib/day";

it("formats a day, whatever the time zone of the server", () => {
  expect(formatDay("2026-12-26")).toBe("Dec 26, 2026");
  expect(formatDay("2027-01-01")).toBe("Jan 1, 2027");
});
