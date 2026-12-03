import { createHash } from "node:crypto";

/** Canonicalize validated JSON values so key order cannot change a request digest. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;

  if (value && typeof value === "object") {
    if (Object.getPrototypeOf(value) !== Object.prototype)
      throw new TypeError("Only plain JSON objects can be hashed.");
    const entries = Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
  }

  if (typeof value === "number" && !Number.isFinite(value))
    throw new TypeError("Only finite JSON numbers can be hashed.");

  const encoded = JSON.stringify(value);
  if (encoded === undefined)
    throw new TypeError("Only JSON values can be hashed.");

  return encoded;
}

export function hashMutationRequest(
  operation: "publish" | "reopen" | "runoff",
  target: string | null,
  payload: unknown,
) {
  return createHash("sha256")
    .update(canonicalJson({ operation, target, payload }))
    .digest();
}

export function classifyIdempotency(
  existingHash: Buffer | null,
  requestHash: Buffer,
) {
  if (!existingHash) return "new" as const;
  return existingHash.equals(requestHash)
    ? ("replay" as const)
    : ("conflict" as const);
}
