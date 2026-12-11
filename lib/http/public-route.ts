import "server-only";

import { apiError } from "./domain-request";
import { configuredAppOrigin } from "./app-origin";
import { checkPublicRateLimit } from "./public-rate-limit";

export async function publicRateResponse(
  operation: "read" | "guest" | "ballot" | "ballotGuest" | "suggestionGuest" | "suggestionRead",
  scope: string,
  requestId: string,
) {
  try {
    const result = await checkPublicRateLimit(operation, scope);

    if (!result.allowed)
      return apiError(
        429,
        "RATE_LIMITED",
        "Too many requests. Try again later.",
        requestId,
        { "Retry-After": String(result.retryAfterSeconds) },
      );
    return null;
  } catch {
    return apiError(
      503,
      "TEMPORARILY_UNAVAILABLE",
      "This poll is temporarily unavailable.",
      requestId,
    );
  }
}

export function publicWritePolicy(request: Request, requestId: string) {
  let origin: string;

  try {
    origin = configuredAppOrigin();
  } catch {
    return apiError(
      503,
      "TEMPORARILY_UNAVAILABLE",
      "Voting is temporarily unavailable.",
      requestId,
    );
  }

  if (request.headers.get("origin") !== origin)
    return apiError(
      403,
      "FORBIDDEN",
      "Request origin is not allowed.",
      requestId,
    );

  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return apiError(
      415,
      "INVALID_CONTENT_TYPE",
      "Send JSON for this request.",
      requestId,
    );

  return null;
}
