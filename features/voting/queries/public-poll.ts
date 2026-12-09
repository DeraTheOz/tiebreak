import { queryOptions } from "@tanstack/react-query";
import type { PublicPoll } from "../types/public-poll";

export const publicPollKey = (slug: string, viewerEpoch: string) =>
  ["public", slug, "current", viewerEpoch] as const;

export async function fetchPublicPoll(slug: string): Promise<PublicPoll> {
  const response = await fetch(
    `/api/v1/public/polls/${encodeURIComponent(slug)}`,
    {
      credentials: "same-origin",
      cache: "no-store",
    },
  );
  const body = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(body.error?.message ?? "Poll unavailable."), {
      code: body.error?.code ?? "UNKNOWN",
      retryAfter: response.headers.get("retry-after"),
    });
  return body.data as PublicPoll;
}

export function publicPollQuery(slug: string, viewerEpoch: string) {
  return queryOptions({
    queryKey: publicPollKey(slug, viewerEpoch),
    queryFn: () => fetchPublicPoll(slug),
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data || data.round.status === "closed") return false;
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      )
        return false;
      return 4000;
    },
  });
}
