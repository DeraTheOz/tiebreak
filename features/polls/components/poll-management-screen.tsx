"use client";

import Link from "next/link";
import { LoadingState } from "@/components/ui/loading-state";
import { BrandLogo } from "@/components/ui/brand-logo";
import { CopyPollLinkButton } from "./copy-poll-link-button";
import { ResultRow } from "@/features/voting/components/result-row";
import { usePollManagement } from "../hooks/use-poll-management";

export function PollManagementScreen({
  creatorId,
  pollId,
  publicUrl,
}: {
  creatorId: string;
  pollId: string;
  publicUrl: string;
}) {
  const management = usePollManagement(creatorId, pollId);
  if (management.isLoading)
    return <LoadingState label="Loading poll details…" />;
  if (!management.data)
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <h1>Poll details unavailable</h1>
        <p role="alert" className="mt-3 text-muted">
          {management.error}
        </p>
        <button
          onClick={() => void management.retry()}
          className="mt-5 font-bold text-brand underline">
          Try again
        </button>
      </main>
    );

  const { data } = management;
  const { round, results } = data;
  const active = round.status === "active";
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-7">
        <BrandLogo href="/dashboard" />
      </div>
      <Link href="/dashboard" className="font-bold text-brand underline">
        Back to your polls
      </Link>
      <header className="mt-7 rounded-card border border-border bg-surface p-5 sm:p-8">
        <p className="text-sm font-bold text-highlight">
          Round {round.number} · {active ? "Active" : "Closed"}
        </p>
        <h1 className="mt-3 wrap-break-word text-3xl sm:text-4xl">
          {data.question}
        </h1>
        {round.description && (
          <p className="mt-3 wrap-break-word text-muted">{round.description}</p>
        )}
        <div className="mt-6 flex flex-wrap items-start gap-4">
          <CopyPollLinkButton url={publicUrl} question={data.question} />
          <Link
            href={publicUrl}
            className="inline-flex min-h-11 items-center font-bold text-brand underline">
            Open public poll
          </Link>
        </div>
      </header>

      {management.isStale && (
        <p
          role="status"
          className="mt-5 rounded-control border border-border p-3">
          Showing the last confirmed results. Refresh to retry.
        </p>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
        <section
          aria-labelledby="results-heading"
          className="min-w-0 rounded-card border border-border bg-surface p-5 sm:p-6">
          <h2 id="results-heading" className="text-2xl">
            {active ? "Live results" : "Final results"}
          </h2>
          <p className="mt-2 text-muted">
            {results.ballotCount}{" "}
            {results.ballotCount === 1 ? "ballot" : "ballots"} ·{" "}
            {results.selectionCount} selections
          </p>
          {results.ballotCount === 0 && (
            <p className="mt-4 text-muted">No votes yet.</p>
          )}
          <ol className="mt-5 grid gap-3">
            {round.options.map((option) => (
              <ResultRow
                key={option.id}
                label={option.label}
                count={option.selectionCount}
                ballotCount={results.ballotCount}
                selected={false}
                leader={option.leader}
                closed={!active}
                tied={results.tied}
              />
            ))}
          </ol>
        </section>
        <aside className="min-w-0 space-y-6">
          <section className="rounded-card border border-border bg-surface p-5 sm:p-6">
            <h2 className="text-2xl">Round settings</h2>
            <dl className="mt-4 grid gap-3 text-sm">
              <div>
                <dt className="font-bold">Opened</dt>
                <dd className="text-muted">
                  {new Date(round.openedAt).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="font-bold">Closes</dt>
                <dd className="text-muted">
                  {round.closesAt
                    ? new Date(round.closesAt).toLocaleString()
                    : "Manually"}
                </dd>
              </div>
              <div>
                <dt className="font-bold">Voting</dt>
                <dd className="text-muted">
                  {round.config.votingMode === "single"
                    ? "One choice"
                    : `Up to ${round.config.maxSelections} choices`}
                </dd>
              </div>
              <div>
                <dt className="font-bold">Participation</dt>
                <dd className="text-muted">
                  {round.config.identityMode === "named"
                    ? "Named"
                    : "Anonymous"}
                </dd>
              </div>
              <div>
                <dt className="font-bold">Public results</dt>
                <dd className="text-muted">
                  {round.config.resultsVisibility.replaceAll("_", " ")}
                </dd>
              </div>
              <div>
                <dt className="font-bold">Vote changes</dt>
                <dd className="text-muted">
                  {round.config.allowVoteChanges ? "Allowed" : "Disabled"}
                </dd>
              </div>
              <div>
                <dt className="font-bold">Suggestions</dt>
                <dd className="text-muted">
                  {round.config.allowSuggestions ? "Enabled" : "Disabled"}
                </dd>
              </div>
            </dl>
          </section>
          {round.config.allowSuggestions && (
            <section className="rounded-card border border-border bg-surface p-5 sm:p-6">
              <h2 className="text-2xl">Suggestions</h2>
              <p className="mt-3 text-muted">
                {data.suggestions.pending} pending · {data.suggestions.approved}{" "}
                approved · {data.suggestions.declined} declined
              </p>
              <p className="mt-2 text-muted">
                {round.options.length} of 10 option places used
              </p>
              <Link
                href={`/dashboard/polls/${pollId}/suggestions`}
                className="mt-4 inline-flex min-h-11 items-center font-bold text-brand underline">
                Review suggestions
              </Link>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
