import type { Outcome } from "@/features/results/utils/calculate";

export function mayStartRunoff(
  source: {
    status: "active" | "closed";
    roundNumber: number;
    ballotCount: bigint;
    outcome: Outcome;
  },
  latestRoundNumber: number,
  hasActiveRound: boolean,
) {
  return (
    source.status === "closed" &&
    source.roundNumber === latestRoundNumber &&
    !hasActiveRound &&
    source.ballotCount > 0n &&
    source.outcome === "tie"
  );
}

export function mayReopen(
  source: { status: "active" | "closed"; roundNumber: number },
  latestRoundNumber: number,
  hasActiveRound: boolean,
) {
  return (
    source.status === "closed" &&
    source.roundNumber === latestRoundNumber &&
    !hasActiveRound
  );
}

/** Runoffs inherit participant and visibility policies, but always use one choice and no suggestions. */
export function runoffConfiguration(source: {
  identityMode: "anonymous" | "named";
  resultsVisibility: "always" | "after_vote" | "after_close";
  allowVoteChanges: boolean;
}) {
  return {
    ...source,
    votingMode: "single" as const,
    maxSelections: 1,
    allowSuggestions: false,
  };
}
