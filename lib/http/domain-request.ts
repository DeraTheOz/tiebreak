import "server-only";

/** Enforce the actual streamed size, even when Content-Length is absent. */
export async function readBoundedJson(
  request: Request,
  maxBytes = 32 * 1024,
): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("Missing JSON body.");

  const chunks: Uint8Array[] = [];
  let size = 0;

  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new RangeError("Request body exceeds the limit.");
    }
    chunks.push(part.value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return JSON.parse(new TextDecoder().decode(bytes));
}

export function apiError(
  status: number,
  code: string,
  message: string,
  requestId: string,
  extraHeaders: Record<string, string> = {},
) {
  return Response.json(
    { error: { code, message, requestId } },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        ...extraHeaders,
      },
    },
  );
}

export function privateData<T>(
  data: T,
  status = 200,
  meta?: Record<string, unknown>,
) {
  return Response.json(
    { data, ...(meta ? { meta } : {}) },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
}
