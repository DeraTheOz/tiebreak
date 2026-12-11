"use client";

import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { CopyPollLinkButton } from "@/features/polls/components/copy-poll-link-button";
import { usePublicVoting } from "../hooks/use-public-voting";
import { VotingOption } from "./voting-option";
import { ResultRow } from "./result-row";
import { AvatarPicker } from "./avatar-picker";
import { SuggestionForm } from "@/features/suggestions/components/suggestion-form";

export function PublicPollScreen({
  slug,
  shareUrl,
}: {
  slug: string;
  shareUrl: string;
}) {
  const voting = usePublicVoting(slug);
  if (voting.loading) return <LoadingState label="Loading poll..." />;
  if (voting.loadError || !voting.poll)
    return (
      <ErrorState
        title={
          voting.loadCode === "NOT_FOUND"
            ? "Poll unavailable"
            : "Could not load this poll"
        }
        description={voting.loadError ?? "Try again in a moment."}
        onRetry={voting.retry}
      />
    );

  const poll = voting.poll;
  const { round, viewer, results } = poll;
  const showForm = viewer.canVote || (viewer.canChangeVote && voting.editing);
  const selected = new Set(voting.selected);
  const own = new Set(viewer.ballot?.optionIds ?? []);
  const closed = round.status === "closed";

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-16 pt-7 sm:px-8 sm:pt-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <BrandLogo />
        <CopyPollLinkButton url={shareUrl} question={poll.question} />
      </header>
      <section className="mt-9">
        <div className="flex flex-wrap items-center gap-2 text-sm font-extrabold uppercase tracking-wide">
          <span
            className={`rounded-full px-3 py-1 ${closed ? "bg-surface-elevated text-muted" : "bg-active text-foreground"}`}>
            {closed ? "Closed" : "Voting open"}
          </span>
          {round.number > 1 && (
            <span className="rounded-full border border-border px-3 py-1 text-muted">
              Round {round.number}
            </span>
          )}
        </div>
        <h1 className="mt-5 wrap-break-word text-4xl sm:text-5xl">
          {poll.question}
        </h1>
        {round.description && (
          <p className="mt-4 whitespace-pre-wrap wrap-break-word text-lg text-muted">
            {round.description}
          </p>
        )}
        <p className="mt-5 text-sm text-muted">
          {closed
            ? `Closed ${new Date(round.closedAt ?? round.closesAt ?? poll.serverTime).toLocaleString()}`
            : round.closesAt
              ? `Voting closes ${new Date(round.closesAt).toLocaleString()}`
              : "No set closing time"}
        </p>
      </section>
      {viewer.hasBallot && !voting.editing && (
        <section
          className="mt-8 rounded-card border border-success/40 bg-surface p-5 sm:p-6"
          aria-live="polite">
          <h2 className="text-2xl">
            {voting.justSubmitted ? "Vote recorded!" : "Your vote is recorded"}
          </h2>
          <p className="mt-2 text-muted">
            You chose{" "}
            {round.options
              .filter((option) => own.has(option.id))
              .map((option) => option.label)
              .join(", ")}
            .
          </p>
          {viewer.identity?.displayName && (
            <p className="mt-2 text-sm text-muted">
              Voting as {viewer.identity.displayName}
            </p>
          )}
          <p className="mt-2 text-sm text-muted">
            {viewer.canChangeVote
              ? "You can change your vote while voting is open."
              : "Your vote cannot be changed in this round."}
          </p>
          {viewer.canChangeVote && (
            <Button
              variant="secondary"
              className="mt-4"
              onClick={voting.beginEdit}>
              Change vote
            </Button>
          )}
        </section>
      )}
      {showForm && (
        <section className="mt-8 rounded-card border border-border bg-surface-elevated p-5 sm:p-7">
          <h2 className="text-2xl">
            {voting.editing ? "Change your vote" : "Cast your vote"}
          </h2>
          <p id="voting-guidance" className="mt-2 text-muted">
            {round.config.votingMode === "single"
              ? "Choose one option, then submit your vote."
              : `Choose up to ${round.config.maxSelections} options. ${voting.selected.length} selected.`}
          </p>
          <fieldset className="mt-5" aria-describedby="voting-guidance">
            <legend className="sr-only">Voting options</legend>
            <div className="grid gap-3">
              {round.options.map((option) => (
                <VotingOption
                  key={option.id}
                  id={option.id}
                  label={option.label}
                  mode={round.config.votingMode}
                  checked={selected.has(option.id)}
                  onChange={() => voting.toggleOption(option.id)}
                  disabled={
                    voting.isSubmitting ||
                    (round.config.votingMode === "multiple" &&
                      !selected.has(option.id) &&
                      selected.size >= round.config.maxSelections)
                  }
                />
              ))}
            </div>
          </fieldset>
          {round.config.identityMode === "named" && !viewer.ballot && (
            <div className="mt-7 border-t border-border pt-6">
              <h3 className="text-xl">Your voting name and avatar</h3>
              <p className="mt-2 text-sm text-muted">
                This name and avatar identify your ballot in this round.
              </p>
              <label
                className="mt-4 block text-sm font-bold"
                htmlFor="participant-name">
                Display name
              </label>
              <input
                id="participant-name"
                type="text"
                maxLength={40}
                autoComplete="nickname"
                value={voting.displayName}
                onChange={(event) => voting.setDisplayName(event.target.value)}
                disabled={voting.isSubmitting}
                aria-describedby={voting.error ? "vote-error" : undefined}
                className="mt-2 min-h-11 w-full rounded-control border border-control-border bg-surface px-4 text-foreground"
              />
              <div className="mt-5">
                <AvatarPicker
                  seed={voting.avatarSeed}
                  onShuffle={voting.shuffleAvatar}
                  disabled={voting.isSubmitting}
                />
              </div>
            </div>
          )}
          {voting.error && (
            <p id="vote-error" role="alert" className="mt-4 text-danger">
              {voting.error}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              onClick={voting.submit}
              pending={voting.isSubmitting}
              disabled={round.options.length < 2 || voting.selected.length < 1}>
              {voting.editing ? "Save changed vote" : "Submit vote"}
            </Button>
            {voting.editing && (
              <Button
                variant="quiet"
                onClick={voting.cancelEdit}
                disabled={voting.isSubmitting}>
                Cancel
              </Button>
            )}
          </div>
          <p className="mt-5 text-xs text-muted">
            Your browser keeps a private participation cookie so this poll can
            recognize your vote. Clearing it or switching devices may prevent
            recognition.
          </p>
        </section>
      )}
      {closed && !viewer.hasBallot && (
        <div className="mt-8 rounded-card border border-border bg-surface p-6">
          <h2 className="text-2xl">Voting has ended</h2>
          <p className="mt-2 text-muted">
            This round is closed. You can still see its final results below.
          </p>
        </div>
      )}
      <section className="mt-8 rounded-card border border-border bg-surface-elevated p-5 sm:p-7">
        <h2 className="text-2xl">
          {closed ? "Final results" : "Current results"}
        </h2>
        {results.state === "locked" ? (
          <p className="mt-3 text-muted">
            {round.config.resultsVisibility === "after_close"
              ? "Results will appear when voting closes."
              : "Vote to see the current results."}
          </p>
        ) : (
          <>
            <p className="mt-3 text-muted">
              {results.ballotCount === 0
                ? "No votes yet."
                : `${results.ballotCount} ${results.ballotCount === 1 ? "ballot" : "ballots"} recorded. Each percentage is the share of ballots selecting that option.`}
            </p>
            {closed && results.outcome === "tie" && (
              <p className="mt-3 font-bold text-highlight">
                This round ended in a tie.
              </p>
            )}
            <ul className="mt-5 grid gap-3">
              {round.options.map((option) => (
                <ResultRow
                  key={option.id}
                  label={option.label}
                  count={
                    results.options.find((item) => item.id === option.id)
                      ?.selectionCount ?? 0
                  }
                  ballotCount={results.ballotCount}
                  selected={own.has(option.id)}
                  leader={results.leaderIds.includes(option.id)}
                  closed={closed}
                  tied={results.leaderIds.length > 1}
                />
              ))}
            </ul>
          </>
        )}
      </section>
      {round.config.allowSuggestions && (
        <SuggestionForm
          slug={slug}
          roundId={round.id}
          canSuggest={viewer.canSuggest && round.options.length < 10}
          closed={closed}
          optionCount={round.options.length}
        />
      )}
      <footer className="mt-10 border-t border-border pt-6 text-sm text-muted">
        Make your own group poll with{" "}
        <Link
          className="font-bold text-brand underline underline-offset-4"
          href="/">
          Tiebreak
        </Link>
        .
      </footer>
    </main>
  );
}
