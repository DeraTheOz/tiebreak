import { beforeEach, describe, expect, it, vi } from "vitest";

const { limit, fromEnv } = vi.hoisted(() => ({ limit: vi.fn(), fromEnv: vi.fn(() => ({})) }));

vi.mock("server-only", () => ({}));
vi.mock("@upstash/redis", () => ({ Redis: { fromEnv } }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow = vi.fn(() => ({}));
    limit = limit;
  },
}));

import { checkPublicationRateLimit } from "@/lib/http/publication-rate-limit";

describe("creator publication limiter", () => {
  beforeEach(() => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    limit.mockReset();
  });

  it("uses a stable opaque key per creator and permits a confirmed result", async () => {
    limit.mockResolvedValue({ success: true, reset: Date.now() + 60_000 });
    await expect(checkPublicationRateLimit("creator-one")).resolves.toMatchObject({ allowed: true });
    await checkPublicationRateLimit("creator-one");
    await checkPublicationRateLimit("creator-two");
    expect(limit.mock.calls[0][0]).toBe(limit.mock.calls[1][0]);
    expect(limit.mock.calls[0][0]).not.toBe(limit.mock.calls[2][0]);
    expect(limit.mock.calls[0][0]).not.toContain("creator-one");
  });

  it("returns a retry interval after exhaustion", async () => {
    limit.mockResolvedValue({ success: false, reset: Date.now() + 30_000 });
    await expect(checkPublicationRateLimit("creator-one")).resolves.toMatchObject({
      allowed: false,
      retryAfterSeconds: 30,
    });
  });

  it("fails closed on timeout, Redis error and missing configuration", async () => {
    limit.mockResolvedValue({ success: true, reason: "timeout", reset: 0 });
    await expect(checkPublicationRateLimit("creator-one")).rejects.toThrow("timed out");
    limit.mockRejectedValue(new Error("Redis unavailable"));
    await expect(checkPublicationRateLimit("creator-one")).rejects.toThrow("Redis unavailable");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    await expect(checkPublicationRateLimit("creator-one")).rejects.toThrow("not configured");
  });
});
