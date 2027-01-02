import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/service");
vi.mock("@/server/notices/service");

import { GET, POST } from "@/app/notices/route";
import { getUser } from "@/server/auth/service";
import { dismissAttempts, getAttemptNotices } from "@/server/notices/service";

const input = {
  organizationId: "3f0f5a0e-6f1b-4c1e-9d38-0a4f7f2f8a11",
  lastAttempt: "7c1d2b3a-1f2e-4d5c-8b9a-0a1b2c3d4e5f",
};

const post = (body: string, type: string | null = "application/json") =>
  POST(
    new NextRequest("http://localhost:3000/notices", {
      method: "POST",
      // Bytes, because a text would get a content type by itself.
      body: new TextEncoder().encode(body),
      headers: type === null ? undefined : { "Content-Type": type },
    }),
  );

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getUser).mockResolvedValue({
    id: "u1",
    email: "ana@example.com",
    language: null,
  });
});

describe("GET /notices", () => {
  it("gives the notices, without a cache", async () => {
    const notices = { channels: ["c1"], notices: [] };
    vi.mocked(getAttemptNotices).mockResolvedValue(notices);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(notices);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("is 503 without an answer from Auth", async () => {
    vi.mocked(getUser).mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(getAttemptNotices).not.toHaveBeenCalled();
  });
});

describe("POST /notices", () => {
  it.each(["application/json", "application/json; charset=utf-8", "Application/JSON"])(
    "dismisses, with the type %s",
    async (type) => {
      const response = await post(JSON.stringify(input), type);
      expect(response.status).toBe(204);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(dismissAttempts).toHaveBeenCalledWith(input);
    },
  );

  it.each([null, "text/plain", "application/x-www-form-urlencoded", "multipart/form-data", "text/plain; application/json"])(
    "is 415 with the type %s, which a form of another site can send",
    async (type) => {
      expect((await post(JSON.stringify(input), type)).status).toBe(415);
      expect(dismissAttempts).not.toHaveBeenCalled();
    },
  );

  it.each([
    "",
    "{",
    "null",
    "[]",
    "{}",
    JSON.stringify({ ...input, lastAttempt: "1" }),
    JSON.stringify({ lastAttempt: input.lastAttempt }),
  ])("is 400 for the body %j", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(dismissAttempts).not.toHaveBeenCalled();
  });

  it("is 503 without an answer from Auth", async () => {
    vi.mocked(getUser).mockResolvedValue(null);
    expect((await post(JSON.stringify(input))).status).toBe(503);
    expect(dismissAttempts).not.toHaveBeenCalled();
  });

  it("leaves the 404 of the service to Next.js", async () => {
    vi.mocked(dismissAttempts).mockRejectedValue(new Error("404"));
    await expect(post(JSON.stringify(input))).rejects.toThrow("404");
  });
});
