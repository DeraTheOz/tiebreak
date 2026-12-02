/**
 * Restrict post-login destinations to local creator workspace paths.
 * @param value - Untrusted return destination from a URL or caller.
 * @returns The accepted path, or /dashboard for any unsupported value.
 */
export function safeReturnTo(value: unknown): string {
  if (typeof value !== "string" || /[\\%\s?#]/u.test(value))
    return "/dashboard";

  if (!/^\/dashboard(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(value)) return "/dashboard";

  return value;
}
