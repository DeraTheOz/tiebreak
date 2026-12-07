export type DashboardPoll = {
  pollId: string;
  slug: string;
  publicUrl: string;
  question: string;
  createdAt: string;
  round: {
    number: number;
    status: "active" | "closed";
    deadlinePassed: boolean;
    closesAt: string | null;
    optionCount: number;
    ballotCount: number;
    pendingSuggestionCount: number;
    optionResults: {
      label: string;
      position: number;
      selectionCount: number;
    }[];
    remainingOptions: number;
  };
};
