import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import {
  apiError,
  privateData,
  readBoundedJson,
} from "@/lib/http/domain-request";
import { publicRateResponse, publicWritePolicy } from "@/lib/http/public-route";
import { guestCookieName } from "@/features/participants/utils/guest-credential";
import {
  submitSuggestion,
  SuggestionError,
} from "@/features/suggestions/services/suggestions.service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string; roundId: string }> },
) {
  const requestId = randomUUID();
  const { slug, roundId } = await params;
  const policy = publicWritePolicy(request, requestId);
  if (policy) return policy;
  const credential = (await cookies()).get(guestCookieName)?.value;
  if (!credential)
    return apiError(
      401,
      "GUEST_REQUIRED",
      "Start participation before suggesting an option.",
      requestId,
    );
  const scope = `${slug}:${createHash("sha256").update(credential).digest("hex")}`;
  const limited = await publicRateResponse("suggestionGuest", scope, requestId);
  if (limited) return limited;
  let body: unknown;
  try {
    body = await readBoundedJson(request);
  } catch (error) {
    return apiError(
      error instanceof RangeError ? 413 : 400,
      "INVALID_INPUT",
      "Check the suggestion request.",
      requestId,
    );
  }
  try {
    return privateData(
      await submitSuggestion(slug, roundId, credential, body),
      201,
    );
  } catch (error) {
    if (error instanceof SuggestionError)
      return apiError(
        error.status,
        error.code,
        error.code === "OPTION_LIMIT_REACHED"
          ? "This round already has ten options."
          : error.code === "DUPLICATE_OPTION" ||
              error.code === "DUPLICATE_SUGGESTION"
            ? "This option has already been proposed."
            : "Suggestion could not be submitted. Refresh the poll and try again.",
        requestId,
      );
    return apiError(
      503,
      "TEMPORARILY_UNAVAILABLE",
      "Suggestion could not be confirmed. Refresh before trying again.",
      requestId,
    );
  }
}
