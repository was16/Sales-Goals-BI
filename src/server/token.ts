import "server-only";
import { createHash, randomBytes } from "node:crypto";

/** A random secret of 256 bits, safe to use in addresses and headers. */
export function createToken() {
  return randomBytes(32).toString("base64url");
}

/**
 * The only form of a token that is stored. Must match private.hash_token in the database, whose
 * comment has the old name and place of this function, because applied migrations do not change.
 */
export function hashToken(token: string) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
