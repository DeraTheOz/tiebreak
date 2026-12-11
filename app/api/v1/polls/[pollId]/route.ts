import { randomUUID } from "node:crypto";
import { getCreatorSession } from "@/lib/auth/session";
import { apiError, privateData } from "@/lib/http/domain-request";
import { getPollManagement } from "@/features/polls/services/poll-management.service";

export async function GET(
  _request: Request,
  context: RouteContext<"/api/v1/polls/[pollId]">,
) {
  const requestId = randomUUID();
  try {
    const session = await getCreatorSession();
    if (!session)
      return apiError(
        401,
        "AUTH_REQUIRED",
        "Sign in to view this poll.",
        requestId,
      );
    if (session.user.emailVerified !== true)
      return apiError(
        403,
        "EMAIL_UNVERIFIED",
        "Verify your email to view this poll.",
        requestId,
      );
    const { pollId } = await context.params;
    const data = await getPollManagement(session.user.id, pollId);
    if (!data)
      return apiError(404, "NOT_FOUND", "Poll unavailable.", requestId);
    return privateData(data, 200);
  } catch {
    return apiError(
      503,
      "TEMPORARILY_UNAVAILABLE",
      "Poll details could not be loaded.",
      requestId,
    );
  }
}
