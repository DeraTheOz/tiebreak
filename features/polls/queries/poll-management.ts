export type PollManagement = {
  pollId: string;
  slug: string;
  question: string;
  round: {
    id: string;
    number: number;
    kind: "original" | "runoff" | "reopened";
    status: "active" | "closed";
    description: string | null;
    openedAt: string;
    closesAt: string | null;
    closedAt: string | null;
    config: {
      votingMode: "single" | "multiple";
      maxSelections: number;
      identityMode: "named" | "anonymous";
      resultsVisibility: "always" | "after_vote" | "after_close";
      allowVoteChanges: boolean;
      allowSuggestions: boolean;
    };
    options: {
      id: string;
      label: string;
      position: number;
      selectionCount: number;
      leader: boolean;
    }[];
  };
  results: {
    ballotCount: number;
    selectionCount: number;
    outcome: "winner" | "tie" | "no_votes" | null;
    tied: boolean;
  };
  suggestions: { pending: number; approved: number; declined: number };
  serverTime: string;
};

export const pollManagementKeys = {
  current: (creatorId: string, pollId: string) =>
    ["creator", creatorId, "poll", pollId] as const,
};

export async function fetchPollManagement(
  pollId: string,
  signal?: AbortSignal,
): Promise<PollManagement> {
  const response = await fetch(`/api/v1/polls/${encodeURIComponent(pollId)}`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok)
    throw new Error(
      response.status === 404
        ? "This poll is unavailable."
        : "Poll details could not be loaded. Try again.",
    );
  const body = (await response.json()) as { data: PollManagement };
  return body.data;
}
