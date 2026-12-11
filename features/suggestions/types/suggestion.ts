export type MySuggestions = {
  roundId: string;
  roundClosed: boolean;
  items: {
    id: string;
    label: string;
    status: "pending" | "approved" | "declined";
    createdAt: string;
    moderatedAt: string | null;
    actionable: boolean;
  }[];
};

export type ModerationQueue = {
  poll: { id: string; question: string };
  round: {
    id: string;
    number: number;
    status: "active" | "closed";
    identityMode: "anonymous" | "named";
    canModerate: boolean;
    optionCount: number;
    capacity: number;
    fairnessWarning: boolean;
  };
  counts: { pending: number; approved: number; declined: number };
  items: {
    id: string;
    label: string;
    status: "pending" | "approved" | "declined";
    createdAt: string;
    moderatedAt: string | null;
    attribution: {
      displayName: string;
      avatarSeed: string | null;
      avatarStyle: string | null;
    } | null;
  }[];
  page: number;
  hasMore: boolean;
};
