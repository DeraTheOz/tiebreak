import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getAuth } from "@/lib/auth/server";
import { safeReturnTo } from "@/features/auth/utils/redirect";

/**
 * Check the session upstream with the SDK cookie cache disabled. React deduplicates
 * calls within a render; a cookie's presence alone never proves authentication.
 * @returns A current managed session, or null when no valid session exists.
 * @throws {Error} When the provider cannot confirm session status.
 */
export const getCreatorSession = cache(async () => {
  // Absence is enough to deny access; presence is never proof of authentication.
  if (!(await cookies()).has("__Secure-neon-auth.session_token")) return null;
  let result;

  try {
    result = await getAuth().getSession({
      query: { disableCookieCache: "true" },
    });
  } catch {
    throw new Error("We couldn't check your session. Please try again.");
  }

  const { data, error } = result;

  if (error)
    throw new Error("We couldn't check your session. Please try again.");

  if (!data?.session || !data.user) return null;

  const expiresAt = new Date(data.session.expiresAt).getTime();

  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null;

  return data;
});

/**
 * Guard each private page or service independently of layout and proxy checks.
 * @param returnTo - Requested workspace destination, restricted to dashboard paths.
 * @returns The verified creator's canonical ID and name.
 */
export async function requireVerifiedCreator(returnTo = "/dashboard") {
  const destination = safeReturnTo(returnTo);
  const session = await getCreatorSession();

  if (!session)
    redirect(`/sign-in?returnTo=${encodeURIComponent(destination)}`);

  if (session.user.emailVerified !== true)
    redirect(`/verify-email?returnTo=${encodeURIComponent(destination)}`);

  return { id: session.user.id, name: session.user.name };
}

/**
 * Redirect existing sessions away from guest auth pages, including unverified
 * creators who still need to complete email verification.
 * @param returnTo - Requested workspace destination, restricted to dashboard paths.
 */
export async function redirectAuthenticated(returnTo: unknown = "/dashboard") {
  const session = await getCreatorSession();

  if (session?.user.emailVerified === true) redirect(safeReturnTo(returnTo));
  if (session)
    redirect(
      `/verify-email?returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`,
    );
}
