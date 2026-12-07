import type { CreatePollInput } from "../schemas/publication";

export type PublishedPoll = {
  pollId: string;
  slug: string;
  roundId: string;
  roundNumber: number;
  openedAt: string;
  closesAt: string | null;
};

export class PublishRequestError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Keep an uncertain publication eligible for an equivalent retry with the same key. */
export async function publishPollRequest(input: {
  payload: CreatePollInput;
  key: string;
}): Promise<PublishedPoll> {
  const response = await fetch("/api/v1/polls", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": input.key,
    },
    body: JSON.stringify(input.payload),
    cache: "no-store",
  });

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const error =
      body && typeof body === "object" && "error" in body ? body.error : null;
    const code =
      error &&
      typeof error === "object" &&
      "code" in error &&
      typeof error.code === "string"
        ? error.code
        : "TEMPORARILY_UNAVAILABLE";

    if (code === "RATE_LIMITED") {
      const seconds = Number(response.headers.get("Retry-After"));
      const wait =
        Number.isFinite(seconds) && seconds > 0
          ? ` in about ${Math.ceil(seconds / 60)} minute${seconds > 60 ? "s" : ""}`
          : " later";
      throw new PublishRequestError(
        code,
        `Too many publication attempts. Try again${wait}. Your entries are still here.`,
      );
    }

    throw new PublishRequestError(
      code,
      code === "IDEMPOTENCY_CONFLICT"
        ? "The poll changed after this publication attempt. Try publishing again."
        : "Publication could not be completed. Your entries are still here; try again.",
    );
  }

  if (!body || typeof body !== "object" || !("data" in body))
    throw new PublishRequestError(
      "INVALID_RESPONSE",
      "Publication response was incomplete. Retry with the same request.",
    );

  return body.data as PublishedPoll;
}
