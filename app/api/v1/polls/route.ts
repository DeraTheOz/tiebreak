import { randomUUID } from "node:crypto";
import { getCreatorSession } from "@/lib/auth/session";
import { apiError, privateData, readBoundedJson } from "@/lib/http/domain-request";
import { publicationAllowedInThisEnvironment } from "@/lib/http/publication-gate";
import { checkPublicationRateLimit } from "@/lib/http/publication-rate-limit";
import { PublicationError, publishPoll } from "@/features/polls/services/publication.service";
import { DashboardQueryError, listCreatorPolls } from "@/features/dashboard/services/dashboard.service";

export async function GET(request: Request) {
  const requestId = randomUUID();
  try {
    const session = await getCreatorSession();
    if (!session) return apiError(401, "AUTH_REQUIRED", "Sign in to see your polls.", requestId);
    if (session.user.emailVerified !== true)
      return apiError(403, "EMAIL_UNVERIFIED", "Verify your email to see your polls.", requestId);
    const params = new URL(request.url).searchParams;
    if ([...params.keys()].some((key) => params.getAll(key).length !== 1))
      return apiError(422, "VALIDATION_ERROR", "Check the dashboard filters.", requestId);
    const result = await listCreatorPolls(session.user.id, Object.fromEntries(params));
    return privateData(result.items, 200, { nextCursor: result.nextCursor, counts: result.counts });
  } catch (error) {
    if (error instanceof DashboardQueryError)
      return apiError(422, "VALIDATION_ERROR", "Check the dashboard filters.", requestId);
    return apiError(503, "TEMPORARILY_UNAVAILABLE", "Polls could not be loaded. Try again.", requestId);
  }
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  const origin = process.env.APP_ORIGIN ?? (process.env.NODE_ENV === "development" ? "http://localhost:3000" : undefined);
  if (!origin) return apiError(503, "TEMPORARILY_UNAVAILABLE", "Publication is unavailable.", requestId);
  if (request.headers.get("origin") !== origin)
    return apiError(403, "FORBIDDEN", "Request origin is not allowed.", requestId);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return apiError(415, "INVALID_CONTENT_TYPE", "Send JSON to publish a poll.", requestId);
  if (process.env.NODE_ENV !== "production" && !publicationAllowedInThisEnvironment())
    return apiError(503, "TEMPORARILY_UNAVAILABLE", "Publication is not available in this environment.", requestId);

  try {
    const session = await getCreatorSession();
    if (!session) return apiError(401, "AUTH_REQUIRED", "Sign in to publish a poll.", requestId);
    if (session.user.emailVerified !== true)
      return apiError(403, "EMAIL_UNVERIFIED", "Verify your email to publish a poll.", requestId);
    let rateLimit: Awaited<ReturnType<typeof checkPublicationRateLimit>>;
    try { rateLimit = await checkPublicationRateLimit(session.user.id); }
    catch { return apiError(503, "TEMPORARILY_UNAVAILABLE", "Publication is temporarily unavailable. Try again.", requestId); }
    if (!rateLimit.allowed)
      return apiError(429, "RATE_LIMITED", "Too many publication attempts. Try again later.", requestId, { "Retry-After": String(rateLimit.retryAfterSeconds) });
    const key = request.headers.get("idempotency-key") ?? "";
    let body: unknown;
    try { body = await readBoundedJson(request); }
    catch (error) {
      return apiError(error instanceof RangeError ? 413 : 400, "INVALID_INPUT", "Check the poll request and try again.", requestId);
    }
    return privateData(await publishPoll(session.user.id, body, key), 201);
  } catch (error) {
    if (error instanceof PublicationError)
      return apiError(error.status, error.code, error.code === "IDEMPOTENCY_CONFLICT" ? "This request key was already used for a different poll." : "Check the poll details and try again.", requestId);
    return apiError(503, "TEMPORARILY_UNAVAILABLE", "Publication could not be completed. Retry with the same request.", requestId);
  }
}
