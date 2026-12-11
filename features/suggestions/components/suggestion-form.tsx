"use client";

import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useSuggestionForm } from "../hooks/use-suggestion-form";

export function SuggestionForm({
  slug,
  roundId,
  canSuggest,
  closed,
  optionCount,
}: {
  slug: string;
  roundId: string;
  canSuggest: boolean;
  closed: boolean;
  optionCount: number;
}) {
  const suggestion = useSuggestionForm(slug, roundId, true);

  return (
    <section
      className="mt-8 rounded-card border border-border bg-surface p-5 sm:p-7"
      aria-labelledby="suggestion-heading">
      <h2 id="suggestion-heading" className="text-2xl">
        Suggest an option
      </h2>
      {closed ? (
        <p className="mt-3 text-muted">
          Suggestions are closed for this round.
        </p>
      ) : optionCount >= 10 ? (
        <p className="mt-3 text-muted">
          This round already has ten options, so no more suggestions can be
          submitted.
        </p>
      ) : (
        <>
          <p className="mt-2 text-muted">
            Ideas are reviewed by the poll creator before they appear as voting
            options. You can suggest before or after voting.
          </p>
          <form onSubmit={suggestion.submit} className="mt-5">
            <label
              htmlFor="suggestion-label"
              className="block text-sm font-bold">
              Your suggestion
            </label>
            <input
              id="suggestion-label"
              maxLength={100}
              aria-invalid={!!suggestion.form.formState.errors.label}
              aria-describedby={
                suggestion.form.formState.errors.label
                  ? "suggestion-label-error"
                  : undefined
              }
              {...suggestion.form.register("label")}
              className="mt-2 min-h-11 w-full rounded-control border border-control-border bg-surface-elevated px-4 text-foreground"
            />
            {suggestion.form.formState.errors.label && (
              <p
                id="suggestion-label-error"
                role="alert"
                className="mt-2 text-danger">
                {suggestion.form.formState.errors.label.message}
              </p>
            )}
            {suggestion.error && (
              <p role="alert" className="mt-2 text-danger">
                {suggestion.error}
              </p>
            )}
            <Button
              type="submit"
              className="mt-4"
              pending={suggestion.pending}
              disabled={!canSuggest}>
              Send suggestion
            </Button>
          </form>
        </>
      )}
      <div className="mt-7 border-t border-border pt-5">
        <h3 className="text-xl">Your suggestions</h3>
        {suggestion.mineLoading ? (
          <p role="status" className="mt-2 flex items-center gap-2 text-muted">
            <LoadingSpinner />
            Loading your suggestions…
          </p>
        ) : suggestion.mineError ? (
          <div role="alert" className="mt-2">
            <p>{suggestion.mineError}</p>
            <button
              type="button"
              onClick={() => void suggestion.retryMine()}
              className="font-bold text-brand underline">
              Try again
            </button>
          </div>
        ) : suggestion.mine?.items.length ? (
          <ul className="mt-3 grid gap-3">
            {suggestion.mine.items.map((item) => (
              <li
                key={item.id}
                className="min-w-0 rounded-control border border-border p-3">
                <span className="wrap-break-word font-bold">{item.label}</span>
                <span className="ml-2 text-sm text-muted">
                  {item.status === "pending" && !item.actionable
                    ? "Pending · round closed"
                    : item.status === "pending"
                      ? "Pending review"
                      : item.status === "approved"
                        ? "Approved"
                        : "Declined"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-muted">
            You have not suggested an option in this round.
          </p>
        )}
      </div>
    </section>
  );
}
