import { describe, expect, it } from "vitest";
import {
  answerStatus,
  finish,
  MIN_INTERVAL,
  nextDelay,
  NO_REQUESTS,
  start,
  want,
} from "@/lib/tv-requests";

describe("answerStatus", () => {
  it.each([
    ["200", { status: 200, type: "basic" }, "ok"],
    ["404", { status: 404, type: "basic" }, "no_access"],
    // What fetch gives for a redirect that it does not follow.
    ["a hidden redirect", { status: 0, type: "opaqueredirect" }, "no_access"],
    ["307", { status: 307, type: "basic" }, "no_access"],
    ["500", { status: 500, type: "basic" }, "failed"],
    ["503", { status: 503, type: "basic" }, "failed"],
    ["429", { status: 429, type: "basic" }, "failed"],
    ["a network error or a timeout", null, "failed"],
  ] as const)("%s", (_, response, status) => {
    expect(answerStatus(response)).toBe(status);
  });
});

describe("nextDelay", () => {
  it("starts the first request at once", () => {
    expect(nextDelay(want(NO_REQUESTS), 0)).toBe(0);
    expect(nextDelay(want(NO_REQUESTS), 123)).toBe(0);
  });

  it("does nothing when nothing changed", () => {
    expect(nextDelay(NO_REQUESTS, 0)).toBeNull();
    expect(nextDelay(finish(start(0)), 60_000)).toBeNull();
  });

  it("makes one request for two announcements within 2 seconds, 2 seconds after the last one", () => {
    let requests = finish(start(1000));
    requests = want(requests);
    expect(nextDelay(requests, 1500)).toBe(MIN_INTERVAL - 500);
    requests = want(requests);
    expect(nextDelay(requests, 2500)).toBe(MIN_INTERVAL - 1500);
    requests = finish(start(3000));
    expect(nextDelay(requests, 3100)).toBeNull();
  });

  it("starts at once when the last request is older", () => {
    expect(nextDelay(want(finish(start(1000))), 1000 + MIN_INTERVAL)).toBe(0);
    expect(nextDelay(want(finish(start(1000))), 90_000)).toBe(0);
  });

  it("makes another request after one that was running when something changed", () => {
    let requests = want(start(1000));
    expect(nextDelay(requests, 1200)).toBeNull();
    expect(nextDelay(requests, 9000)).toBeNull();
    requests = finish(requests);
    expect(nextDelay(requests, 1300)).toBe(MIN_INTERVAL - 300);
    expect(nextDelay(requests, 9000)).toBe(0);
  });
});
