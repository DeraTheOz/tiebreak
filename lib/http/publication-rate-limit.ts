import "server-only";
import { createHash } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const PUBLICATIONS_PER_HOUR = 10;
let publicationLimiter: Ratelimit | undefined;

function getPublicationLimiter() {
  if (
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  )
    throw new Error("Publication rate limiter is not configured.");

  publicationLimiter ??= new Ratelimit({
    redis: Redis.fromEnv(),
    limiter: Ratelimit.slidingWindow(PUBLICATIONS_PER_HOUR, "1 h"),
    prefix: "tiebreak:poll-publication:v1",
    analytics: false,
    timeout: 3000,
  });
  return publicationLimiter;
}

/** A timeout is unavailable, not permission to write without a limiter decision. */
export async function checkPublicationRateLimit(creatorId: string) {
  const key = createHash("sha256").update(creatorId).digest("hex");
  const result = await getPublicationLimiter().limit(key);

  if (result.reason === "timeout")
    throw new Error("Publication rate limiter timed out.");

  return {
    allowed: result.success,
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((result.reset - Date.now()) / 1000),
    ),
  };
}
