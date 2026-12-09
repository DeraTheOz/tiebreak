export type PublicPoll = {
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
      identityMode: "anonymous" | "named";
      resultsVisibility: "always" | "after_vote" | "after_close";
      allowVoteChanges: boolean;
      allowSuggestions: boolean;
    };
    options: { id: string; label: string; position: number }[];
  };
  serverTime: string;
  viewer: {
    hasBallot: boolean;
    ballot: { optionIds: string[]; revision: number } | null;
    identity: {
      displayName: string;
      avatarSeed: string;
      avatarStyle: string;
    } | null;
    canVote: boolean;
    canChangeVote: boolean;
    canSuggest: boolean;
  };
  results:
    | { state: "locked" }
    | {
        state: "visible";
        ballotCount: number;
        selectionCount: number;
        options: { id: string; selectionCount: number }[];
        leaderIds: string[];
        outcome: "winner" | "tie" | "no_votes" | null;
      };
};
