import "server-only";

/** Never derive public links or trusted write origins from request Host headers. */
export function configuredAppOrigin() {
  const origin =
    process.env.APP_ORIGIN ??
    (process.env.NODE_ENV === "development"
      ? "http://localhost:3000"
      : undefined);
  if (!origin) throw new Error("APP_ORIGIN is required.");
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw new Error("APP_ORIGIN must be an origin without a path.");
  return origin;
}
