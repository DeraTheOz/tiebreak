"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { suggestionInputSchema } from "../schemas/suggestion";
import { postSuggestion } from "../mutations/suggestions";
import { fetchMySuggestions, suggestionKeys } from "../queries/suggestions";
import type { z } from "zod";

type FormValues = z.infer<typeof suggestionInputSchema>;

export function useSuggestionForm(
  slug: string,
  roundId: string,
  enabled: boolean,
) {
  const form = useForm<FormValues>({
    resolver: zodResolver(suggestionInputSchema),
    defaultValues: { label: "" },
  });
  const client = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);
  const mine = useQuery({
    queryKey: suggestionKeys.mine(slug, roundId),
    queryFn: ({ signal }) => fetchMySuggestions(slug, roundId, signal),
    enabled,
    retry: false,
    refetchOnWindowFocus: true,
    refetchInterval: (query) =>
      query.state.data?.roundClosed ||
      typeof document === "undefined" ||
      document.visibilityState !== "visible"
        ? false
        : 4_000,
  });
  const mutation = useMutation({
    mutationFn: (label: string) => postSuggestion(slug, roundId, label),
    retry: false,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    void form.handleSubmit((values) => {
      if (inFlight.current || pending || mutation.isPending) return;
      inFlight.current = true;
      setError(null);
      startTransition(async () => {
        try {
          await mutation.mutateAsync(values.label);
          form.reset();
          await client.invalidateQueries({
            queryKey: suggestionKeys.mine(slug, roundId),
          });
          toast.success("Suggestion sent for review.");
        } catch (cause) {
          const failure = cause as Error & { code?: string };
          setError(failure.message);
          if (
            [
              "ROUND_CHANGED",
              "ROUND_CLOSED",
              "OPTION_LIMIT_REACHED",
              "SUGGESTIONS_DISABLED",
            ].includes(failure.code ?? "")
          ) {
            void client.invalidateQueries({ queryKey: ["public", slug] });
            void mine.refetch();
          }
        } finally {
          inFlight.current = false;
        }
      });
    })(event);
  }

  return {
    form,
    submit,
    error,
    pending: pending || mutation.isPending,
    mine: mine.data,
    mineLoading: mine.isPending,
    mineError: mine.error?.message,
    retryMine: mine.refetch,
  };
}
