import "server-only";

import { createNeonAuth } from "@neon/auth/next/server";

/**
 * Read provider configuration when auth is used so imports stay safe during setup.
 * @throws {Error} When the managed auth URL or cookie secret is unavailable.
 */
export function getAuth() {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;

  if (!baseUrl || !secret || secret.length < 32) {
    throw new Error("Authentication is not configured.");
  }

  return createNeonAuth({ baseUrl, cookies: { secret }, logLevel: "silent" });
}
