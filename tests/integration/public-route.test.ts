import { beforeEach, describe, expect, it, vi } from "vitest";

const limiter = vi.hoisted(() => ({ check: vi.fn() }));
vi.mock("@/lib/http/public-rate-limit", () => ({ checkPublicRateLimit: limiter.check }));

import { publicRateResponse, publicWritePolicy } from "@/lib/http/public-route";

describe("public voting transport policy", () => {
  beforeEach(() => {
    vi.stubEnv("APP_ORIGIN", "https://tiebreak.example");
    limiter.check.mockReset();
  });

  it("requires the exact configured origin and JSON for writes", () => {
    const request = (origin?: string, contentType = "application/json") => new Request("https://tiebreak.example/api/v1/public/polls/slug/guest", {
      method: "POST", headers: { ...(origin ? { Origin: origin } : {}), "Content-Type": contentType },
    });
    expect(publicWritePolicy(request(), "request-id")?.status).toBe(403);
    expect(publicWritePolicy(request("https://other.example"), "request-id")?.status).toBe(403);
    expect(publicWritePolicy(request("https://tiebreak.example", "text/plain"), "request-id")?.status).toBe(415);
    expect(publicWritePolicy(request("https://tiebreak.example"), "request-id")).toBeNull();
  });

  it("returns retry guidance on exhaustion and fails closed on limiter errors", async () => {
    limiter.check.mockResolvedValueOnce({ allowed: true, retryAfterSeconds: 1 });
    expect(await publicRateResponse("ballot", "scope", "request-id")).toBeNull();
    limiter.check.mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 37 });
    const denied = await publicRateResponse("ballot", "scope", "request-id");
    expect(denied?.status).toBe(429);
    expect(denied?.headers.get("Retry-After")).toBe("37");
    limiter.check.mockRejectedValueOnce(new Error("provider secret must stay private"));
    const unavailable = await publicRateResponse("ballot", "scope", "request-id");
    expect(unavailable?.status).toBe(503);
    expect(await unavailable?.text()).not.toContain("provider secret");
  });
});
