import { describe, expect, it } from "vitest";
import { createToken, hashToken } from "@/server/token";

describe("tokens", () => {
  it("are URL-safe, carry 32 bytes and differ every time", () => {
    const token = createToken();
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(createToken()).not.toBe(token);
  });

  it("hash to the value the database computes", () => {
    // The same value is asserted in supabase/tests/invitations.test.sql.
    expect(hashToken("fixed-test-token")).toBe(
      "abae2c734c2b0249ef1d413fdf30c332c6875fde570f9bbeef4295966f0b4943",
    );
  });
});
