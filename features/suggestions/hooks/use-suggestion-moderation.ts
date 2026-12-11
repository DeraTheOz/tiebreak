"use client";

import { useRef, useState, useTransition } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { fetchModerationQueue, suggestionKeys } from "../queries/suggestions";
import { postModeration } from "../mutations/suggestions";
import { creatorPollKeys } from "@/features/dashboard/queries/creator-polls";
import { pollManagementKeys } from "@/features/polls/queries/poll-management";

type Status = "pending" | "approved" | "declined";

export function useSuggestionModeration(
  creatorId: string,
  pollId: string,
  roundId: string,
) {
  const [status, setStatus] = useState<Status>("pending");
  const [page, setPage] = useState(1);
  const [confirmationId, setConfirmationId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);
  const client = useQueryClient();
  const queue = useQuery({
    queryKey: suggestionKeys.moderation(
      creatorId,
      pollId,
      roundId,
      status,
      page,
    ),
    queryFn: ({ signal }) =>
      fetchModerationQueue(pollId, roundId, status, page, signal),
    retry: 1,
    refetchOnWindowFocus: true,
    refetchInterval: (query) =>
      query.state.data?.round.canModerate &&
      typeof document !== "undefined" &&
      document.visibilityState === "visible"
        ? 4_000
        : false,
  });
  const mutation = useMutation({
    mutationFn: ({
      id,
      decision,
      acknowledgeFairness,
    }: {
      id: string;
      decision: "approve" | "decline";
      acknowledgeFairness: boolean;
    }) => postModeration(pollId, roundId, id, decision, acknowledgeFairness),
    retry: false,
  });

  function decide(
    id: string,
    decision: "approve" | "decline",
    acknowledgeFairness = false,
  ) {
    if (inFlight.current || pending || mutation.isPending) return;
    inFlight.current = true;
    setActiveId(id);
    setError(null);
    startTransition(async () => {
      try {
        await mutation.mutateAsync({ id, decision, acknowledgeFairness });
        setConfirmationId(null);
        await Promise.all([
          client.invalidateQueries({
            queryKey: suggestionKeys.moderationRoot(creatorId, pollId, roundId),
          }),
          client.invalidateQueries({
            queryKey: pollManagementKeys.current(creatorId, pollId),
          }),
          client.invalidateQueries({
            queryKey: creatorPollKeys.all(creatorId),
          }),
          client.invalidateQueries({ queryKey: ["public"] }),
          client.invalidateQueries({ queryKey: ["guest"] }),
        ]);
        toast.success(
          decision === "approve"
            ? "Suggestion approved."
            : "Suggestion declined.",
        );
      } catch (cause) {
        const failure = cause as Error & { code?: string };
        if (failure.code === "FAIRNESS_CONFIRMATION_REQUIRED")
          setConfirmationId(id);
        else setError(failure.message);
        if (
          [
            "FAIRNESS_CONFIRMATION_REQUIRED",
            "OPTION_LIMIT_REACHED",
            "SUGGESTION_RESOLVED",
            "ROUND_CHANGED",
            "ROUND_CLOSED",
            "DUPLICATE_OPTION",
          ].includes(failure.code ?? "")
        )
          void queue.refetch();
      } finally {
        inFlight.current = false;
        setActiveId(null);
      }
    });
  }

  return {
    queue: queue.data,
    loading: queue.isPending,
    loadError: queue.error?.message,
    retry: queue.refetch,
    status,
    page,
    setStatus: (next: Status) => {
      setStatus(next);
      setPage(1);
      setError(null);
    },
    nextPage: () => setPage((value) => value + 1),
    previousPage: () => setPage((value) => Math.max(1, value - 1)),
    confirmationId,
    cancelConfirmation: () => setConfirmationId(null),
    approve: (id: string) => {
      if (queue.data?.round.fairnessWarning) setConfirmationId(id);
      else decide(id, "approve");
    },
    confirmApproval: () => {
      if (confirmationId) decide(confirmationId, "approve", true);
    },
    decline: (id: string) => decide(id, "decline"),
    activeId,
    pending: pending || mutation.isPending,
    error,
  };
}
