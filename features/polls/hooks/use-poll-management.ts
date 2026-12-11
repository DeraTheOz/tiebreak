"use client";

import { useQuery } from "@tanstack/react-query";
import {
  fetchPollManagement,
  pollManagementKeys,
} from "../queries/poll-management";

/** Refresh active rounds only while the management page is visible. */
export function usePollManagement(creatorId: string, pollId: string) {
  const query = useQuery({
    queryKey: pollManagementKeys.current(creatorId, pollId),
    queryFn: ({ signal }) => fetchPollManagement(pollId, signal),
    refetchInterval: (current) =>
      current.state.data?.round.status === "active" &&
      typeof document !== "undefined" &&
      document.visibilityState === "visible"
        ? 4_000
        : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    staleTime: 3_000,
    retry: 1,
  });

  return {
    data: query.data,
    isLoading: query.isPending,
    isError: query.isError,
    error: query.error?.message,
    isStale: query.isError && !!query.data,
    retry: query.refetch,
  };
}
