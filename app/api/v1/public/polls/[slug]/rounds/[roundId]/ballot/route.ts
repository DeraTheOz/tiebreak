import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import {
  apiError,
  privateData,
  readBoundedJson,
} from "@/lib/http/domain-request";
import { publicRateResponse, publicWritePolicy } from "@/lib/http/public-route";
import { guestCookieName } from "@/features/participants/utils/guest-credential";
import {
  PublicVotingError,
  submitPublicBallot,
} from "@/features/voting/services/public-voting.service";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ slug: string; roundId: string }> },
) {
  const requestId = randomUUID();
  const { slug, roundId } = await params;
  const policy = publicWritePolicy(request, requestId);
  if (policy) return policy;

  const limited = await publicRateResponse("ballot", slug, requestId);
  if (limited) return limited;
  const credential = (await cookies()).get(guestCookieName)?.value;

  if (credential) {
    const scope = `${slug}:${createHash("sha256").update(credential).digest("hex")}`;
    const guestLimit = await publicRateResponse(
      "ballotGuest",
      scope,
      requestId,
    );
    if (guestLimit) return guestLimit;
  }

  let body: unknown;
  try {
    body = await readBoundedJson(request);
  } catch (error) {
    return apiError(
      error instanceof RangeError ? 413 : 400,
      "INVALID_INPUT",
      "Check the ballot request.",
      requestId,
    );
  }

  try {
    const result = await submitPublicBallot(slug, roundId, credential, body);
    return privateData(result.data, result.created ? 201 : 200);
  } catch (error) {
    if (error instanceof PublicVotingError) {
      const message =
        error.code === "ROUND_CLOSED" || error.code === "ROUND_CHANGED"
          ? "This voting round is no longer open. Refresh the poll."
          : error.code === "BALLOT_REVISION_CONFLICT"
            ? "Your ballot changed elsewhere. Refresh before saving again."
            : error.code === "VOTE_CHANGES_DISABLED"
              ? "This poll does not allow vote changes."
              : "Check your ballot and try again.";
      return apiError(error.status, error.code, message, requestId);
    }

    return apiError(
      503,
      "TEMPORARILY_UNAVAILABLE",
      "Your ballot could not be confirmed. Refresh to check it before retrying.",
      requestId,
    );
  }
}
