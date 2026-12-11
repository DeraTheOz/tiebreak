import "server-only";

import { createHash } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

type PublicOperation =
  | "read"
  | "guest"
  | "ballot"
  | "ballotGuest"
  | "suggestionGuest"
  | "suggestionRead";

const limits: Record<PublicOperation, number> = {
  read: 1_000_000,
  guest: 10_000,
  ballot: 30_000,
  ballotGuest: 60,
  suggestionGuest: 5,
  suggestionRead: 1_200,
};
const limiters = new Map<PublicOperation, Ratelimit>();

/** Keys use a poll locator or a one-way guest scope, never untrusted forwarded IP headers. */
export async function checkPublicRateLimit(
  operation: PublicOperation,
  scope: string,
) {
  if (
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  )
    throw new Error("Public rate limiter is not configured.");

  let limiter = limiters.get(operation);
  if (!limiter) {
    limiter = new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(
        limits[operation],
        operation === "suggestionGuest" ? "10 m" : "1 h",
      ),
      prefix: `tiebreak:public:${operation}:v2`,
      analytics: false,
      timeout: 3000,
    });
    limiters.set(operation, limiter);
  }

  const key = createHash("sha256").update(scope).digest("hex");
  const result = await limiter.limit(key);

  if (result.reason === "timeout")
    throw new Error("Public rate limiter timed out.");

  return {
    allowed: result.success,
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((result.reset - Date.now()) / 1000),
    ),
  };
}
