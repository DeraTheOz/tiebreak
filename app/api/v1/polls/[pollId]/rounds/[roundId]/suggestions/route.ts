import { randomUUID } from "node:crypto";
import { getCreatorSession } from "@/lib/auth/session";
import { apiError, privateData } from "@/lib/http/domain-request";
import {
  getModerationQueue,
  SuggestionError,
} from "@/features/suggestions/services/suggestions.service";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ pollId: string; roundId: string }> },
) {
  const requestId = randomUUID();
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
    if (request.url.length > 2048)
      return apiError(
        422,
        "VALIDATION_ERROR",
        "Check the queue filters.",
        requestId,
      );
    const { pollId, roundId } = await params;
    const query = new URL(request.url).searchParams;
    if (
      [...query.keys()].some(
        (key) =>
          !["status", "page"].includes(key) || query.getAll(key).length !== 1,
      )
    )
      return apiError(
        422,
        "VALIDATION_ERROR",
        "Check the queue filters.",
        requestId,
      );
    const status = query.get("status") ?? "pending";
    const page = Number(query.get("page") ?? "1");
    if (
      !(["pending", "approved", "declined"] as string[]).includes(status) ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 1000
    )
      return apiError(
        422,
        "VALIDATION_ERROR",
        "Check the queue filters.",
        requestId,
      );
    return privateData(
      await getModerationQueue(
        session.user.id,
        pollId,
        roundId,
        status as "pending" | "approved" | "declined",
        page,
      ),
    );
  } catch (error) {
    if (error instanceof SuggestionError)
      return apiError(
        error.status,
        error.code,
        "Suggestions unavailable.",
        requestId,
      );
    return apiError(
      503,
      "TEMPORARILY_UNAVAILABLE",
      "Suggestions could not be loaded.",
      requestId,
    );
  }
}
