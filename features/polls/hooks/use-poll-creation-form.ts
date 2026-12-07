"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import toast from "react-hot-toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { newPollConfigurationDefaults } from "../schemas/configuration";
import { createPollSchema, type CreatePollInput } from "../schemas/publication";
import {
  publishPollRequest,
  PublishRequestError,
} from "../mutations/publish-poll";
import { localDeadlineToIso } from "../utils/local-deadline";
import { publicationAttempt } from "../utils/publication-attempt";

/** Keeps form values and the publication key together across uncertain retries. */
export function usePollCreationForm(creatorId: string) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [deadlineMode, setDeadlineMode] = useState<
    "duration" | "absolute" | "manual"
  >("duration");
  const [customLocal, setCustomLocal] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const busy = useRef(false);
  const attempt = useRef<{ payload: string; key: string } | null>(null);

  const form = useForm<CreatePollInput>({
    resolver: zodResolver(createPollSchema),
    mode: "onTouched",
    defaultValues: {
      question: "",
      description: null,
      options: [{ label: "" }, { label: "" }],
      config: {
        votingMode: newPollConfigurationDefaults.votingMode,
        maxSelections: newPollConfigurationDefaults.maxSelections,
        identityMode: newPollConfigurationDefaults.identityMode,
        resultsVisibility: newPollConfigurationDefaults.resultsVisibility,
        allowVoteChanges: newPollConfigurationDefaults.allowVoteChanges,
        allowSuggestions: newPollConfigurationDefaults.allowSuggestions,
      },
      deadline: { kind: "duration", seconds: 86_400 },
    },
  });

  const fields = useFieldArray({ control: form.control, name: "options" });
  // Every field has a default; RHF's partial watch type is wider than this form state.
  const values = useWatch({ control: form.control }) as CreatePollInput;
  const mutation = useMutation({
    mutationFn: publishPollRequest,
    retry: false,
  });

  function setVotingMode(mode: "single" | "multiple") {
    form.setValue("config.votingMode", mode, { shouldValidate: true });
    form.setValue("config.maxSelections", mode === "single" ? 1 : 2, {
      shouldValidate: true,
    });
  }

  function setSetting(
    setting: "allowVoteChanges" | "allowSuggestions",
    checked: boolean,
  ) {
    form.setValue(`config.${setting}`, checked, {
      shouldValidate: true,
      shouldDirty: true,
    });
  }

  function addOption() {
    if (fields.fields.length < 10)
      fields.append({ label: "" }, { shouldFocus: true });
  }

  function removeOption(index: number) {
    if (fields.fields.length <= 2) return;
    fields.remove(index);
    const current = form.getValues("config.maxSelections");
    if (
      form.getValues("config.votingMode") === "multiple" &&
      current > fields.fields.length - 1
    ) {
      form.setValue("config.maxSelections", fields.fields.length - 1, {
        shouldValidate: true,
      });
      setError("Selection limit adjusted to fit the remaining options.");
    }
  }

  function chooseDeadline(mode: "duration" | "absolute" | "manual") {
    setDeadlineMode(mode);
    setCustomError(null);
    if (mode === "manual")
      form.setValue("deadline", { kind: "manual" }, { shouldValidate: true });
    if (mode === "duration")
      form.setValue(
        "deadline",
        { kind: "duration", seconds: 86_400 },
        { shouldValidate: true },
      );
    if (mode === "absolute" && customLocal) setCustomDeadline(customLocal);
  }

  function setCustomDeadline(value: string) {
    setCustomLocal(value);
    const iso = localDeadlineToIso(value);
    if (!iso) {
      setCustomError(
        "Choose an unambiguous future date and time in your local time zone.",
      );
      return;
    }
    setCustomError(null);
    form.setValue(
      "deadline",
      { kind: "absolute", at: iso },
      { shouldValidate: true },
    );
  }

  const submit = form.handleSubmit(
    (payload) => {
      if (busy.current) return;
      if (deadlineMode === "absolute" && (customError || !customLocal)) {
        setCustomError("Choose a future date and time.");
        return;
      }
      busy.current = true;
      setError(null);

      const serialized = JSON.stringify(payload);
      attempt.current = publicationAttempt(attempt.current, serialized, () =>
        crypto.randomUUID(),
      );
      const key = attempt.current.key;

      startTransition(async () => {
        try {
          const published = await mutation.mutateAsync({ payload, key });
          await queryClient.invalidateQueries({
            queryKey: ["creator", creatorId, "polls"],
          });
          toast.success("Poll published. Your share link is ready.");
          router.push(`/dashboard/polls/${published.pollId}/published`);
        } catch (reason) {
          if (
            reason instanceof PublishRequestError &&
            reason.code === "IDEMPOTENCY_CONFLICT"
          )
            attempt.current = null;
          const message =
            reason instanceof Error
              ? reason.message
              : "Publication could not be completed. Try again.";
          setError(message);
          toast.error(message);
        } finally {
          busy.current = false;
        }
      });
    },
    () => {
      const first = document.querySelector<HTMLElement>(
        "[aria-invalid='true']",
      );
      first?.focus();
    },
  );

  return {
    form,
    fields,
    values,
    pending: pending || mutation.isPending,
    error,
    submit,
    setVotingMode,
    setSetting,
    addOption,
    removeOption,
    deadlineMode,
    chooseDeadline,
    customLocal,
    customError,
    setCustomDeadline,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}
