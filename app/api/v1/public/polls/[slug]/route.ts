import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { apiError, privateData } from "@/lib/http/domain-request";
import { publicRateResponse } from "@/lib/http/public-route";
import { guestCookieName } from "@/features/participants/utils/guest-credential";
import {
  getCurrentPublicPoll,
  PublicVotingError,
} from "@/features/voting/services/public-voting.service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const requestId = randomUUID();
  const { slug } = await params;
  const limited = await publicRateResponse("read", slug, requestId);
  if (limited) return limited;

  try {
    const credential = (await cookies()).get(guestCookieName)?.value;
    return privateData(await getCurrentPublicPoll(slug, credential));
  } catch (error) {
    if (error instanceof PublicVotingError)
      return apiError(
        error.status,
        error.code,
        "This poll link is unavailable.",
        requestId,
      );

    return apiError(
      503,
      "TEMPORARILY_UNAVAILABLE",
      "This poll could not be loaded. Try again.",
      requestId,
    );
  }
}
