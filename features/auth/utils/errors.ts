/**
 * Map returned or thrown SDK errors to fixed messages without showing raw provider text.
 * @param error - An unknown SDK result error or thrown value.
 * @param fallback - Safe message for errors without a recognized public code.
 * @returns A user-facing message that does not include provider internals.
 */
export function authErrorMessage(
  error: unknown,
  fallback = "We couldn't complete that request. Please try again.",
) {
  // Neon AuthHttpError carries raw Better Auth fields in .error
  const outer = typeof error === "object" && error !== null ? error : {};
  const nested =
    "error" in outer && typeof outer.error === "object" && outer.error !== null
      ? outer.error
      : outer;

  const code = "code" in nested ? nested.code : undefined;
  const status = "status" in nested ? nested.status : undefined;

  if (status === 429 || code === "TOO_MANY_ATTEMPTS")
    return "Too many attempts. Please wait before trying again.";

  if (code === "EMAIL_NOT_VERIFIED" || code === "email_not_confirmed")
    return "Verify your email before signing in. Use the verification link below to request a code.";

  if (code === "PASSWORD_TOO_SHORT")
    return "Use at least 8 characters for your password.";

  if (code === "PASSWORD_TOO_LONG")
    return "Use no more than 128 characters for your password.";

  return fallback;
}
