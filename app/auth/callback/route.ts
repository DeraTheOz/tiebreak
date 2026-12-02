import { NextResponse } from "next/server";
import { requireVerifiedCreator } from "@/lib/auth/session";
import { safeReturnTo } from "@/features/auth/utils/redirect";

/**
 * Finish the OAuth redirect after the proxy exchanges the challenge and the
 * managed session confirms a verified creator.
 * @param request - Supplies only an untrusted return destination and error flag.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const destination = safeReturnTo(url.searchParams.get("returnTo"));

  if (url.searchParams.has("error"))
    return NextResponse.redirect(new URL("/sign-in?error=oauth", url));

  await requireVerifiedCreator(destination);
  const response = NextResponse.redirect(new URL(destination, url));

  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");

  return response;
}
