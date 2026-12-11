import { randomUUID } from "node:crypto";
import { getCreatorSession } from "@/lib/auth/session";
import {
  apiError,
  privateData,
  readBoundedJson,
} from "@/lib/http/domain-request";
import { publicWritePolicy } from "@/lib/http/public-route";
import { checkModerationRateLimit } from "@/lib/http/moderation-rate-limit";
import {
  moderateSuggestion,
  SuggestionError,
} from "@/features/suggestions/services/suggestions.service";

export async function POST(
  request: Request,
  {
    params,
  }: {
    params: Promise<{ pollId: string; roundId: string; suggestionId: string }>;
  },
) {
  const requestId = randomUUID();
  const policy = publicWritePolicy(request, requestId);
  if (policy) return policy;

  try {
    const session = await getCreatorSession();
    if (!session)
      return apiError(
        401,
        "AUTH_REQUIRED",
        "Sign in to review suggestions.",
        requestId,
      );

    if (session.user.emailVerified !== true)
      return apiError(
        403,
        "EMAIL_UNVERIFIED",
        "Verify your email to review suggestions.",
        requestId,
      );

    const limit = await checkModerationRateLimit(session.user.id);
    if (!limit.allowed)
      return apiError(
        429,
        "RATE_LIMITED",
        "Too many moderation attempts. Try again later.",
        requestId,
        { "Retry-After": String(limit.retryAfterSeconds) },
      );

    let body: unknown;
    try {
      body = await readBoundedJson(request, 1024);
    } catch (error) {
      return apiError(
        error instanceof RangeError ? 413 : 400,
        "INVALID_INPUT",
        "Check the approval request.",
        requestId,
      );
    }

    const { pollId, roundId, suggestionId } = await params;
    return privateData(
      await moderateSuggestion(
        session.user.id,
        pollId,
        roundId,
        suggestionId,
        "approve",
        body,
      ),
    );
  } catch (error) {
    if (error instanceof SuggestionError)
      return apiError(
        error.status,
        error.code,
        error.code === "FAIRNESS_CONFIRMATION_REQUIRED"
          ? "Existing voters cannot select the new option. Confirm to proceed."
          : error.code === "OPTION_LIMIT_REACHED"
            ? "This round already has ten options."
            : "Approval could not be completed. Refresh the queue.",
        requestId,
      );

    return apiError(
      503,
      "TEMPORARILY_UNAVAILABLE",
      "Approval could not be confirmed. Refresh the queue.",
      requestId,
    );
  }
}
