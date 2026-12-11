import Link from "next/link";
import type { DashboardPoll } from "../types/dashboard";
import { CopyPollLinkButton } from "@/features/polls/components/copy-poll-link-button";

export function DashboardPollCard({ poll }: { poll: DashboardPoll }) {
  const status =
    poll.round.status === "closed"
      ? "Closed"
      : poll.round.deadlinePassed
        ? "Deadline reached"
        : "Active";

  return (
    <article className="min-w-0 rounded-card border border-border bg-surface p-5 sm:p-6">
      <p className="text-sm font-bold text-highlight">
        {status} · Round {poll.round.number}
      </p>
      <h3 className="mt-3 wrap-break-word text-2xl">{poll.question}</h3>
      <p className="mt-4 text-sm text-muted">
        {poll.round.closesAt
          ? `Closes ${new Date(poll.round.closesAt).toLocaleString()}`
          : "Closes manually"}
      </p>
      <div
        className="mt-5 grid gap-2"
        aria-label="Current round selection counts">
        {poll.round.optionResults.map((option) => (
          <div
            key={option.position}
            className="flex min-w-0 justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{option.label}</span>
            <span>{option.selectionCount} selections</span>
          </div>
        ))}
        {poll.round.remainingOptions > 0 && (
          <p className="text-sm text-muted">
            + {poll.round.remainingOptions} more options
          </p>
        )}
      </div>
      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-4 text-sm">
        <span>{poll.round.ballotCount} ballots</span>
        <span>{poll.round.optionCount} options</span>
        {poll.round.pendingSuggestionCount > 0 && (
          <span>{poll.round.pendingSuggestionCount} pending suggestions</span>
        )}
      </div>
      <div className="mt-5 flex flex-wrap items-start gap-3">
        <CopyPollLinkButton url={poll.publicUrl} question={poll.question} />
        <Link
          href={`/dashboard/polls/${poll.pollId}`}
          className="inline-flex min-h-11 items-center font-bold text-brand underline">
          Manage poll
        </Link>
        <Link
          href={`/dashboard/polls/${poll.pollId}/published`}
          className="inline-flex min-h-11 items-center font-bold text-brand underline">
          Share details
        </Link>
      </div>
    </article>
  );
}
