import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const guestCookieName =
  process.env.NODE_ENV === "production"
    ? "__Host-tiebreak-guest"
    : "tiebreak-guest";

function signingKey(secret: string) {
  if (secret.length < 32) throw new Error("INVALID_GUEST_CREDENTIAL_CONFIG");
  return secret;
}

function signature(token: string, secret: string) {
  return createHmac("sha256", signingKey(secret))
    .update(`tiebreak-guest-issue:v1:${token}`)
    .digest("base64url");
}

/** A shared browser token is keyed per poll, so database records cannot link activity across polls. */
export function deriveGuestHash(
  pollId: string,
  credential: string,
  secret: string,
) {
  if (!validGuestCredential(credential, secret))
    throw new Error("INVALID_GUEST_CREDENTIAL_CONFIG");
  return createHmac("sha256", secret)
    .update(`tiebreak-guest:v1:${pollId.length}:${pollId}:${credential}`)
    .digest();
}

export function newGuestCredential(secret: string) {
  const token = randomBytes(32).toString("base64url");
  return `${token}.${signature(token, secret)}`;
}

/** A valid signature proves the browser token was issued here before it can create a participant. */
export function validGuestCredential(
  value: string | undefined,
  secret: string,
) {
  if (!value || !/^[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/.test(value))
    return false;
  const [token, supplied] = value.split(".");
  const expected = signature(token, secret);
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

/** Invalid or absent cookies never resolve to a participant; configuration failures stay visible. */
export function guestHashForPoll(pollId: string, credential: string | undefined) {
  if (!credential) return null;
  const secret = process.env.GUEST_CREDENTIAL_SECRET;
  if (!secret || secret.length < 32) throw new Error("GUEST_SECRET_NOT_CONFIGURED");
  return validGuestCredential(credential, secret)
    ? deriveGuestHash(pollId, credential, secret)
    : null;
}
