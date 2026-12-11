import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { apiError, privateData } from "@/lib/http/domain-request";
import { publicRateResponse } from "@/lib/http/public-route";
import { guestCookieName } from "@/features/participants/utils/guest-credential";
import {
  getMySuggestions,
  SuggestionError,
} from "@/features/suggestions/services/suggestions.service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; roundId: string }> },
) {
  const requestId = randomUUID();
  const { slug, roundId } = await params;
  const credential = (await cookies()).get(guestCookieName)?.value;
  if (!credential)
    return apiError(
      401,
      "GUEST_REQUIRED",
      "Start participation to see your suggestions.",
      requestId,
    );
  const scope = `${slug}:${createHash("sha256").update(credential).digest("hex")}`;
  const limited = await publicRateResponse("suggestionRead", scope, requestId);
  if (limited) return limited;
  try {
    return privateData(await getMySuggestions(slug, roundId, credential));
  } catch (error) {
    if (error instanceof SuggestionError)
      return apiError(
        error.status,
        error.code,
        "Suggestions unavailable for this participant and round.",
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
