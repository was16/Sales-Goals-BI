import { describe, expect, it } from "vitest";
import { addCreatedToken } from "@/lib/created-tokens";

const store = { label: "Store", token: "first" };
const site = { label: "Site", token: "second" };

describe("addCreatedToken", () => {
  it("shows the first token", () => {
    expect(addCreatedToken([], store)).toEqual([store]);
  });

  it("keeps the others after a new one, the newest first", () => {
    expect(addCreatedToken([store], site)).toEqual([site, store]);
  });

  it("keeps two tokens with the same label", () => {
    const again = { ...store, token: "third" };
    expect(addCreatedToken([store], again)).toEqual([again, store]);
  });

  it("keeps every token after an error", () => {
    expect(addCreatedToken([site, store], undefined)).toEqual([site, store]);
  });
});
