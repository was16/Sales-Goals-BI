import { describe, expect, it } from "vitest";
import { noticeAfter, visibleNotices } from "@/lib/notices";

const aurora = { organizationName: "Aurora", lastAttempt: "a1" };
const harbor = { organizationName: "Harbor", lastAttempt: "h1" };

describe("visibleNotices", () => {
  it("shows all of them when none was dismissed", () => {
    expect(visibleNotices([aurora, harbor], [])).toEqual([aurora, harbor]);
  });

  it("hides the dismissed one, also when the server still sends it", () => {
    expect(visibleNotices([aurora, harbor], ["a1"])).toEqual([harbor]);
  });

  it("shows the next one of the same organization", () => {
    const next = { ...aurora, lastAttempt: "a2" };
    expect(visibleNotices([next], ["a1"])).toEqual([next]);
  });
});

describe("noticeAfter", () => {
  it.each([
    ["the next one", "b", ["a", "b", "c"], ["a", "c"], "c"],
    ["the one after it, when both left", "a", ["a", "b", "c"], ["c"], "c"],
    ["none after the last one", "c", ["a", "b", "c"], ["a", "b"], null],
    ["none after the only one", "a", ["a"], [], null],
  ])("is %s", (_, left, before, now, next) => {
    expect(noticeAfter(left, before, now)).toBe(next);
  });
});
