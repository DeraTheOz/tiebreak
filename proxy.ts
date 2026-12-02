import { NextRequest, NextResponse } from "next/server";
import { getAuth } from "@/lib/auth/server";

/**
 * Let Neon's SDK complete the OAuth challenge exchange. The destination page
 * still checks the verified managed session before granting workspace access.
 */
export async function proxy(request: NextRequest) {
  try {
    const response = await getAuth().middleware({ publicRoutes: ["/auth/callback"], loginUrl: "/sign-in" })(request);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    return NextResponse.redirect(new URL("/sign-in?error=unavailable", request.url));
  }
}

export const config = { matcher: ["/auth/callback"] };
