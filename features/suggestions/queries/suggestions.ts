import type { ModerationQueue, MySuggestions } from "../types/suggestion";

export const suggestionKeys = {
  mine: (slug: string, roundId: string) =>
    ["guest", slug, roundId, "suggestions"] as const,
  moderation: (
    creatorId: string,
    pollId: string,
    roundId: string,
    status: string,
    page: number,
  ) =>
    [
      "creator",
      creatorId,
      "suggestions",
      pollId,
      roundId,
      status,
      page,
    ] as const,
  moderationRoot: (creatorId: string, pollId: string, roundId: string) =>
    ["creator", creatorId, "suggestions", pollId, roundId] as const,
};

async function readData<T>(response: Response): Promise<T> {
  const body = await response.json();
  if (!response.ok)
    throw Object.assign(
      new Error(body.error?.message ?? "Suggestions unavailable."),
      {
        code: body.error?.code ?? "UNKNOWN",
        retryAfter: response.headers.get("retry-after"),
      },
    );
  return body.data as T;
}

export async function fetchMySuggestions(
  slug: string,
  roundId: string,
  signal?: AbortSignal,
) {
  return readData<MySuggestions>(
    await fetch(
      `/api/v1/public/polls/${encodeURIComponent(slug)}/rounds/${encodeURIComponent(roundId)}/suggestions/mine`,
      { credentials: "same-origin", cache: "no-store", signal },
    ),
  );
}

export async function fetchModerationQueue(
  pollId: string,
  roundId: string,
  status: "pending" | "approved" | "declined",
  page: number,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ status, page: String(page) });
  return readData<ModerationQueue>(
    await fetch(
      `/api/v1/polls/${encodeURIComponent(pollId)}/rounds/${encodeURIComponent(roundId)}/suggestions?${params}`,
      { cache: "no-store", signal },
    ),
  );
}
