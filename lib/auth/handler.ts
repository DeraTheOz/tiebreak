import "server-only";

import { getAuth } from "@/lib/auth/server";
import { authRequestSchema } from "@/lib/auth/request-policy";

/** Return a stable public error without exposing provider details. */
function failure(status: number, code: string) {
  return Response.json(
    { code, message: "Authentication request could not be completed." },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
}

/**
 * Bound the streamed body even when Content-Length is absent or misleading.
 * @returns The parsed JSON payload, or an empty object for an absent body.
 * @throws {RangeError} When the body exceeds 32 KiB.
 * @throws {SyntaxError} When the body is not valid JSON.
 */
async function readAuthBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return {};

  const chunks: Uint8Array[] = [];
  let size = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    size += value.byteLength;

    if (size > 32 * 1024) {
      await reader.cancel();
      throw new RangeError("Authentication request too large.");
    }

    chunks.push(value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return JSON.parse(new TextDecoder().decode(bytes));
}

/**
 * Validate the app's auth transport policy, then delegate credentials, cookies,
 * and CSRF handling to the managed SDK.
 * @param request - Untrusted auth request whose method, origin, and body are checked.
 * @param context - Contains the awaited catch-all auth path from Next.js.
 * @returns The managed response or a stable, no-store public error.
 */
export async function handleAuth(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const path = (await context.params).path.join("/");

  try {
    if (request.method === "POST") {
      const origin =
        process.env.APP_ORIGIN ??
        (process.env.NODE_ENV === "development"
          ? "http://localhost:3000"
          : undefined);

      if (!origin) return failure(503, "AUTH_UNAVAILABLE");
      if (request.headers.get("origin") !== origin)
        return failure(403, "INVALID_ORIGIN");

      if (
        request.headers.get("content-type")?.split(";")[0] !==
        "application/json"
      )
        return failure(415, "INVALID_CONTENT_TYPE");

      const schema = authRequestSchema(path, origin);

      if (!schema) return failure(404, "NOT_FOUND");
      let body: unknown;

      try {
        body = await readAuthBody(request);
      } catch (error) {
        return failure(
          error instanceof RangeError ? 413 : 400,
          "INVALID_INPUT",
        );
      }

      const input = schema.safeParse(body);
      if (!input.success) return failure(400, "INVALID_INPUT");

      const headers = new Headers(request.headers);
      headers.delete("content-length");

      request = new Request(request.url, {
        method: "POST",
        headers,
        body: JSON.stringify(input.data),
      });
    } else if (request.method !== "GET" || path !== "get-session") {
      return failure(404, "NOT_FOUND");
    }

    const response = await getAuth()
      .handler()
      [request.method === "GET" ? "GET" : "POST"](request, context);

    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");

    if (response.status >= 500) return failure(503, "AUTH_UNAVAILABLE");
    if (response.status >= 400) {
      const body = await response.json().catch(() => null);

      const publicCodes = new Set([
        "EMAIL_NOT_VERIFIED",
        "PASSWORD_TOO_SHORT",
        "PASSWORD_TOO_LONG",
        "TOO_MANY_ATTEMPTS",
      ]);

      return failure(
        response.status,
        publicCodes.has(body?.code) ? body.code : "AUTH_FAILED",
      );
    }

    return response;
  } catch {
    return failure(503, "AUTH_UNAVAILABLE");
  }
}
