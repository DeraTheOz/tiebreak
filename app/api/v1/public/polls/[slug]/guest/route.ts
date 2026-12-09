import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import {
  apiError,
  privateData,
  readBoundedJson,
} from "@/lib/http/domain-request";
import { publicRateResponse, publicWritePolicy } from "@/lib/http/public-route";
import {
  guestCookieName,
  newGuestCredential,
  validGuestCredential,
} from "@/features/participants/utils/guest-credential";
import {
  initializeGuest,
  PublicVotingError,
} from "@/features/voting/services/public-voting.service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const requestId = randomUUID();
  const { slug } = await params;
  const policy = publicWritePolicy(request, requestId);
  if (policy) return policy;

  const limited = await publicRateResponse("guest", slug, requestId);
  if (limited) return limited;

  try {
    const body = await readBoundedJson(request, 256);

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.keys(body).length !== 0
    )
      return apiError(
        422,
        "VALIDATION_ERROR",
        "Check the guest request.",
        requestId,
      );

    const cookieStore = await cookies();
    const previous = cookieStore.get(guestCookieName)?.value;
    const secret = process.env.GUEST_CREDENTIAL_SECRET;

    if (!secret || secret.length < 32)
      throw new Error("GUEST_SECRET_NOT_CONFIGURED");

    const credential = validGuestCredential(previous, secret)
      ? previous!
      : newGuestCredential(secret);
    const result = await initializeGuest(slug, credential);

    if (credential !== previous)
      cookieStore.set(guestCookieName, credential, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 90 * 24 * 60 * 60,
      });

    return privateData(result);
  } catch (error) {
    if (error instanceof PublicVotingError)
      return apiError(
        error.status,
        error.code,
        "This poll link is unavailable.",
        requestId,
      );

    if (error instanceof RangeError || error instanceof SyntaxError)
      return apiError(
        error instanceof RangeError ? 413 : 400,
        "INVALID_INPUT",
        "Check the guest request.",
        requestId,
      );

    return apiError(
      503,
      "TEMPORARILY_UNAVAILABLE",
      "Participation is temporarily unavailable.",
      requestId,
    );
  }
}
