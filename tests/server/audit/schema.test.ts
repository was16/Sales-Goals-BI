import { describe, expect, it } from "vitest";
import { ACTIONS_BY_SUBJECT, beforeSchema, PAYLOADS, subjectSchema } from "@/server/audit/schema";

const actions = Object.values(ACTIONS_BY_SUBJECT).flat();

describe("the actions", () => {
  it("are 23, each one in only one subject", () => {
    expect(actions).toHaveLength(23);
    expect(new Set(actions).size).toBe(23);
  });

  it("all have a schema for the payload", () => {
    expect(Object.keys(PAYLOADS).sort()).toEqual([...actions].sort());
  });
});

describe("the address", () => {
  it.each(Object.keys(ACTIONS_BY_SUBJECT))("accepts the subject %s", (subject) => {
    expect(subjectSchema.parse(subject)).toBe(subject);
  });

  it.each([undefined, null, "", "all", "Sales", "toString", ["sales", "goals"]])(
    "has no subject with %j",
    (subject) => expect(subjectSchema.parse(subject)).toBeNull(),
  );

  it("only starts after a uuid", () => {
    const id = "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11";
    expect(beforeSchema.parse(id)).toBe(id);
    for (const value of [undefined, "1", [id, id]]) expect(beforeSchema.parse(value)).toBeNull();
  });
});
