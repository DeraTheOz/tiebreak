"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/loading-state";
import { BrandLogo } from "@/components/ui/brand-logo";
import { useSuggestionModeration } from "../hooks/use-suggestion-moderation";

export function ModerationQueue({
  creatorId,
  pollId,
  roundId,
}: {
  creatorId: string;
  pollId: string;
  roundId: string;
}) {
  const moderation = useSuggestionModeration(creatorId, pollId, roundId);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (moderation.confirmationId && !element.open) element.showModal();
    if (!moderation.confirmationId && element.open) {
      element.close();
      if (trigger.current?.isConnected) trigger.current.focus();
      else heading.current?.focus();
    }
  }, [moderation.confirmationId]);
  if (moderation.loading) return <LoadingState label="Loading suggestions…" />;
  if (!moderation.queue)
    return (
      <main className="mx-auto max-w-4xl px-5 py-10">
        <h1>Suggestions unavailable</h1>
        <p role="alert" className="mt-3 text-muted">
          {moderation.loadError}
        </p>
        <button
          onClick={() => void moderation.retry()}
          className="mt-4 font-bold text-brand underline">
          Try again
        </button>
      </main>
    );
  const { queue } = moderation;

  return (
    <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-12">
      <div className="mb-7">
        <BrandLogo href="/dashboard" />
      </div>
      <Link
        href={`/dashboard/polls/${pollId}`}
        className="font-bold text-brand underline">
        Back to poll
      </Link>
      <header className="mt-7 rounded-card border border-border bg-surface p-5 sm:p-7">
        <p className="text-sm font-bold text-highlight">
          Round {queue.round.number} ·{" "}
          {queue.round.status === "active" ? "Active" : "Closed"}
        </p>
        <h1
          ref={heading}
          tabIndex={-1}
          className="mt-3 wrap-break-word text-3xl">
          Review suggestions
        </h1>
        <p className="mt-2 wrap-break-word text-muted">{queue.poll.question}</p>
        <p className="mt-4 text-sm text-muted">
          {queue.round.optionCount} of {queue.round.capacity} voting options
          used. Pending ideas are not voting options.
        </p>
        {!queue.round.canModerate && (
          <p className="mt-3 font-bold text-muted">
            This round is read-only; suggestions cannot be moderated.
          </p>
        )}
        {queue.round.optionCount >= queue.round.capacity && (
          <p className="mt-3 font-bold text-highlight">
            The option limit has been reached. Pending suggestions cannot be
            approved.
          </p>
        )}
      </header>
      <nav aria-label="Suggestion status" className="mt-6 flex flex-wrap gap-2">
        {(["pending", "approved", "declined"] as const).map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => moderation.setStatus(status)}
            aria-current={moderation.status === status ? "page" : undefined}
            className={`min-h-11 rounded-full border px-4 font-bold capitalize ${moderation.status === status ? "border-brand bg-brand text-background" : "border-border bg-surface text-foreground"}`}>
            {status} ({queue.counts[status]})
          </button>
        ))}
      </nav>
      {moderation.error && (
        <p
          role="alert"
          className="mt-5 rounded-control border border-danger p-3 text-danger">
          {moderation.error}
        </p>
      )}
      <section className="mt-6" aria-label={`${moderation.status} suggestions`}>
        {queue.items.length === 0 ? (
          <div className="rounded-card border border-border bg-surface p-6">
            <h2 className="text-xl">
              {moderation.status === "pending"
                ? "All caught up!"
                : `No ${moderation.status} suggestions yet`}
            </h2>
          </div>
        ) : (
          <ul className="grid gap-4">
            {queue.items.map((item) => (
              <li
                key={item.id}
                className="min-w-0 rounded-card border border-border bg-surface p-5 sm:p-6">
                <p className="wrap-break-word text-xl font-bold">
                  {item.label}
                </p>
                <p className="mt-2 text-sm text-muted">
                  {queue.round.identityMode === "anonymous"
                    ? "Anonymous participant"
                    : (item.attribution?.displayName ??
                      "Name not supplied yet")}{" "}
                  · Suggested {new Date(item.createdAt).toLocaleString()}
                </p>
                <p className="mt-2 text-sm font-bold capitalize">
                  {item.status}
                  {item.status === "pending" && !queue.round.canModerate
                    ? " · round closed"
                    : ""}
                </p>
                {item.status === "pending" && queue.round.canModerate && (
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Button
                      type="button"
                      pending={
                        moderation.activeId === item.id && moderation.pending
                      }
                      disabled={
                        moderation.pending ||
                        queue.round.optionCount >= queue.round.capacity
                      }
                      onClick={(event) => {
                        trigger.current = event.currentTarget;
                        moderation.approve(item.id);
                      }}>
                      Approve
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      pending={
                        moderation.activeId === item.id && moderation.pending
                      }
                      disabled={moderation.pending}
                      onClick={() => moderation.decline(item.id)}>
                      Decline
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="mt-6 flex gap-3">
        <Button
          type="button"
          variant="secondary"
          disabled={moderation.page <= 1}
          onClick={moderation.previousPage}>
          Previous
        </Button>
        <span className="self-center text-sm">Page {moderation.page}</span>
        <Button
          type="button"
          variant="secondary"
          disabled={!queue.hasMore}
          onClick={moderation.nextPage}>
          Next
        </Button>
      </div>
      <dialog
        ref={dialog}
        onCancel={moderation.cancelConfirmation}
        aria-labelledby="fairness-heading"
        className="m-auto max-w-md rounded-card border border-border bg-surface p-6 text-foreground backdrop:bg-black/70">
        <h2 id="fairness-heading" className="text-2xl">
          Confirm this approval
        </h2>
        <p className="mt-3 text-muted">
          People who already voted could not choose this new option, and this
          poll does not allow vote changes. Their ballots will stay as they are.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button
            type="button"
            variant="secondary"
            onClick={moderation.cancelConfirmation}
            disabled={moderation.pending}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={moderation.confirmApproval}
            pending={moderation.pending}>
            Approve anyway
          </Button>
        </div>
      </dialog>
    </main>
  );
}
