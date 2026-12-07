import type { DashboardPoll } from "../types/dashboard";

export type DashboardPage = {
  data: DashboardPoll[];
  meta: {
    nextCursor: string | null;
    counts: { all: number; active: number; closed: number };
  };
};

/** Scope private collection keys to the non-secret managed creator ID. */
export const creatorPollKeys = {
  all: (creatorId: string) => ["creator", creatorId, "polls"] as const,
  list: (creatorId: string, status: string, sort: string, q: string) =>
    ["creator", creatorId, "polls", status, sort, q] as const,
};

export async function fetchCreatorPolls(input: {
  status: "all" | "active" | "closed";
  sort: "recent" | "deadline";
  q: string;
  cursor?: string;
  signal?: AbortSignal;
}): Promise<DashboardPage> {
  const params = new URLSearchParams({
    status: input.status,
    sort: input.sort,
    q: input.q,
  });

  if (input.cursor) params.set("cursor", input.cursor);
  const response = await fetch(`/api/v1/polls?${params}`, {
    cache: "no-store",
    signal: input.signal,
  });

  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Your session has ended. Please sign in again."
        : "Your polls could not be loaded. Try again.",
    );
  return response.json() as Promise<DashboardPage>;
}
