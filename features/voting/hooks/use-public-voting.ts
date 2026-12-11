"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  initializePublicGuest,
  putPublicBallot,
} from "../mutations/public-ballot";
import { publicPollKey, publicPollQuery } from "../queries/public-poll";

type PublicError = Error & { code?: string; retryAfter?: string | null };

export function usePublicVoting(slug: string) {
  const queryClient = useQueryClient();
  const [viewerEpoch, setViewerEpoch] = useState("visitor");
  const [guestReady, setGuestReady] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);
  const [guestCode, setGuestCode] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [avatarSeed, setAvatarSeed] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<string | null>(null);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);
  const initialized = useRef(false);
  const seenRound = useRef<string | null>(null);
  const seenRevision = useRef<number | null>(null);
  const mutation = useMutation({
    mutationFn: ({
      roundId,
      optionIds,
      expectedRevision,
      identity,
    }: {
      roundId: string;
      optionIds: string[];
      expectedRevision: number | null;
      identity?: {
        displayName: string;
        avatarSeed: string;
        avatarStyle: "adventurer";
      };
    }) =>
      putPublicBallot(slug, roundId, { optionIds, expectedRevision, identity }),
    retry: false,
  });

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    void initializePublicGuest(slug)
      .then(() => {
        queryClient.removeQueries({ queryKey: ["public", slug] });
        queryClient.removeQueries({ queryKey: ["guest", slug] });
        setViewerEpoch(crypto.randomUUID());
        setGuestReady(true);
        setGuestError(null);
      })
      .catch((cause: PublicError) => {
        setGuestError(cause.message);
        setGuestCode(cause.code ?? null);
      });
  }, [slug, queryClient]);

  const pollQuery = useQuery({
    ...publicPollQuery(slug, viewerEpoch),
    enabled: guestReady,
  });
  const poll = pollQuery.data;

  useEffect(() => {
    if (!poll) return;
    let cancelled = false;
    const revision = poll.viewer.ballot?.revision ?? null;

    if (seenRound.current !== poll.round.id) {
      seenRound.current = poll.round.id;
      seenRevision.current = revision;
      queueMicrotask(() => {
        if (cancelled) return;
        setSelected(poll.viewer.ballot?.optionIds ?? []);
        setEditing(false);
        setJustSubmitted(false);
        setError(null);
      });
    } else if (seenRevision.current !== revision) {
      seenRevision.current = revision;
      queueMicrotask(() => {
        if (cancelled) return;
        if (editing)
          setError(
            "Your ballot changed elsewhere. Review the latest vote before saving.",
          );
        else setSelected(poll.viewer.ballot?.optionIds ?? []);
      });
    }

    if (poll.viewer.identity?.displayName) {
      queueMicrotask(() => {
        if (cancelled) return;
        setDisplayName(poll.viewer.identity!.displayName);
        if (poll.viewer.identity!.avatarSeed)
          setAvatarSeed(poll.viewer.identity!.avatarSeed);
      });
    }

    if (poll.round.status === "closed")
      queueMicrotask(() => {
        if (!cancelled) setEditing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [poll, editing]);

  function toggleOption(id: string) {
    if (!poll || (!poll.viewer.canVote && !editing)) return;
    setError(null);
    if (poll.round.config.votingMode === "single") {
      setSelected([id]);
      return;
    }
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : current.length < poll.round.config.maxSelections
          ? [...current, id]
          : current,
    );
  }

  function beginEdit() {
    if (!poll?.viewer.canChangeVote) return;
    setSelected(poll.viewer.ballot?.optionIds ?? []);
    setEditing(true);
    setError(null);
  }

  function cancelEdit() {
    setSelected(poll?.viewer.ballot?.optionIds ?? []);
    setEditing(false);
    setError(null);
  }

  function submit() {
    if (!poll || inFlight.current || pending || mutation.isPending) return;
    const { round } = poll;

    if (
      selected.length < 1 ||
      selected.length > round.config.maxSelections ||
      (round.config.votingMode === "single" && selected.length !== 1)
    ) {
      setError("Choose a valid number of options before submitting.");
      return;
    }

    if (
      round.config.identityMode === "named" &&
      !poll.viewer.ballot &&
      !displayName.trim()
    ) {
      setError("Enter your display name before voting.");
      return;
    }

    inFlight.current = true;
    setError(null);

    startTransition(async () => {
      try {
        const data = await mutation.mutateAsync({
          roundId: round.id,
          optionIds: selected,
          expectedRevision: poll.viewer.ballot?.revision ?? null,
          ...(!poll.viewer.ballot && round.config.identityMode === "named"
            ? {
                identity: {
                  displayName: displayName.trim(),
                  avatarSeed,
                  avatarStyle: "adventurer" as const,
                },
              }
            : {}),
        });

        queryClient.setQueryData(publicPollKey(slug, viewerEpoch), data);
        await queryClient.invalidateQueries({ queryKey: ["public", slug] });
        setEditing(false);
        setJustSubmitted(true);
        toast.success("Your vote was recorded.");
      } catch (cause) {
        const failure = cause as PublicError;
        setError(failure.message);
        if (
          [
            "ROUND_CHANGED",
            "ROUND_CLOSED",
            "BALLOT_REVISION_CONFLICT",
            "TEMPORARILY_UNAVAILABLE",
          ].includes(failure.code ?? "")
        )
          void pollQuery.refetch();
      } finally {
        inFlight.current = false;
      }
    });
  }

  return {
    poll,
    loading: !guestError && (!guestReady || pollQuery.isPending),
    loadError:
      guestError ?? (pollQuery.error as PublicError | null)?.message ?? null,
    loadCode: guestCode ?? (pollQuery.error as PublicError | null)?.code,
    retry: () => {
      if (guestError) {
        initialized.current = false;
        setGuestError(null);
        setGuestCode(null);
        void initializePublicGuest(slug)
          .then(() => {
            queryClient.removeQueries({ queryKey: ["public", slug] });
            queryClient.removeQueries({ queryKey: ["guest", slug] });
            setViewerEpoch(crypto.randomUUID());
            setGuestReady(true);
          })
          .catch((cause: PublicError) => {
            setGuestError(cause.message);
            setGuestCode(cause.code ?? null);
          });
      } else void pollQuery.refetch();
    },
    selected,
    editing,
    displayName,
    avatarSeed,
    error,
    justSubmitted,
    isSubmitting: pending || mutation.isPending,
    setDisplayName,
    shuffleAvatar: () => setAvatarSeed(crypto.randomUUID()),
    toggleOption,
    beginEdit,
    cancelEdit,
    submit,
  };
}
