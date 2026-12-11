import "server-only";

import { createHash } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

let limiter: Ratelimit | undefined;

/** Moderation writes fail closed when the shared limiter cannot decide. */
export async function checkModerationRateLimit(creatorId: string) {
  if (
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  )
    throw new Error("Moderation rate limiter is not configured.");
  limiter ??= new Ratelimit({
    redis: Redis.fromEnv(),
    limiter: Ratelimit.slidingWindow(30, "1 m"),
    prefix: "tiebreak:moderation:v1",
    analytics: false,
    timeout: 3000,
  });
  const result = await limiter.limit(
    createHash("sha256").update(creatorId).digest("hex"),
  );
  if (result.reason === "timeout")
    throw new Error("Moderation rate limiter timed out.");
  return {
    allowed: result.success,
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((result.reset - Date.now()) / 1000),
    ),
  };
}
