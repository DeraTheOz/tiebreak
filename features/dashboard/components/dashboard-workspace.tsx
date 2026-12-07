"use client";

import Link from "next/link";
import { CircleCheck, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/ui/brand-logo";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { RadioChoiceGroup } from "@/components/ui/radio-choice-group";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { useCreatorDashboard } from "../hooks/use-creator-dashboard";
import { DashboardPollCard } from "./dashboard-poll-card";

export function DashboardWorkspace({
  creatorId,
  name,
}: {
  creatorId: string;
  name: string;
}) {
  const dashboard = useCreatorDashboard(creatorId);
  const polls = dashboard.polls;

  return (
    <main className="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <BrandLogo href="/dashboard" />
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/dashboard/polls/new"
            className="inline-flex min-h-11 items-center gap-2 rounded-control bg-brand px-5 font-bold text-on-accent">
            <Plus size={18} aria-hidden="true" />
            New poll
          </Link>
          <SignOutButton />
        </div>
      </header>
      <div className="mt-12">
        <p className="text-sm font-extrabold uppercase tracking-wider text-highlight">
          Creator workspace
        </p>
        <h1 className="mt-2 wrap-break-word text-4xl sm:text-5xl">
          Your polls, {name}.
        </h1>
        <p className="mt-4 text-muted">
          One place for the questions you’ve put to the group.
        </p>
      </div>
      {dashboard.isLoading ? (
        <div
          className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center"
          role="status">
          <LoadingSpinner size="large" />
          <span className="font-display text-xl text-foreground">
            Loading your polls…
          </span>
        </div>
      ) : dashboard.isError && !polls ? (
        <div
          className="mt-12 rounded-card border border-border bg-surface p-7"
          role="alert">
          <p>{dashboard.error}</p>
          <Button
            className="mt-4"
            variant="secondary"
            onClick={() => void dashboard.retry()}>
            Try again
          </Button>
        </div>
      ) : polls?.length === 0 &&
        dashboard.status === "all" &&
        !dashboard.searchInput ? (
        <section className="mt-12 rounded-card border border-border bg-surface p-8 text-center sm:p-14">
          <CircleCheck
            size={56}
            strokeWidth={1.5}
            aria-hidden="true"
            className="mx-auto text-highlight"
          />
          <h2 className="mt-5 text-3xl">No polls. Yet.</h2>
          <p className="mx-auto mt-3 max-w-md text-muted">
            Your group’s next decision starts with a question. Create a poll,
            then share its link.
          </p>
          <Link
            href="/dashboard/polls/new"
            className="mt-6 inline-flex min-h-11 items-center rounded-control bg-brand px-6 font-bold text-on-accent">
            Create your first poll
          </Link>
        </section>
      ) : (
        <section className="mt-10" aria-labelledby="polls-heading">
          <h2 id="polls-heading" className="text-3xl">
            My polls
          </h2>
          <div
            role="group"
            aria-label="Poll status"
            className="mt-5 flex flex-wrap gap-2">
            {(["all", "active", "closed"] as const).map((status) => (
              <Button
                key={status}
                variant={dashboard.status === status ? "primary" : "secondary"}
                aria-pressed={dashboard.status === status}
                onClick={() => dashboard.setStatus(status)}>
                {status === "all"
                  ? "All"
                  : status === "active"
                    ? "Active"
                    : "Closed"}
                {dashboard.counts && (
                  <span
                    className={`ml-2 min-w-6 rounded-full px-2 py-0.5 text-center text-xs font-extrabold ${status === "active" ? "bg-active text-foreground" : status === "closed" ? "bg-highlight text-on-accent" : "bg-foreground text-background"}`}>
                    {dashboard.counts[status]}
                  </span>
                )}
              </Button>
            ))}
          </div>
          <form
            onSubmit={dashboard.search}
            className="mt-5 flex flex-wrap gap-2">
            <label htmlFor="poll-search" className="sr-only">
              Search poll questions
            </label>
            <input
              id="poll-search"
              value={dashboard.searchInput}
              onChange={(event) => dashboard.setSearchInput(event.target.value)}
              maxLength={100}
              placeholder="Search questions"
              className="min-h-11 min-w-0 flex-1 rounded-control border border-control-border bg-surface px-4"
            />
            <Button type="submit" variant="secondary">
              <Search size={18} aria-hidden="true" />
              Search
            </Button>
          </form>
          <fieldset className="mt-4">
            <legend className="font-bold">Sort polls</legend>
            <div className="mt-2 max-w-xl">
              <RadioChoiceGroup
                label="Sort polls"
                name="poll-sort"
                value={dashboard.sort}
                options={[
                  { value: "recent", label: "Most recent" },
                  { value: "deadline", label: "Approaching deadline" },
                ]}
                onChange={dashboard.setSort}
                columns
              />
            </div>
          </fieldset>
          {dashboard.isRefetching && (
            <p
              role="status"
              className="mt-3 flex items-center justify-center gap-2 text-sm text-muted">
              <LoadingSpinner />
              Refreshing polls…
            </p>
          )}
          {dashboard.isError && (
            <p role="alert" className="mt-3 text-danger">
              {dashboard.error} Showing the last loaded data.
            </p>
          )}
          {polls?.length === 0 ? (
            <p className="mt-10 text-muted">
              No polls match this view. Try another status or search.
            </p>
          ) : (
            <div className="mt-7 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {polls?.map((poll) => (
                <DashboardPollCard key={poll.pollId} poll={poll} />
              ))}
            </div>
          )}
          {dashboard.hasNextPage && (
            <Button
              variant="secondary"
              pending={dashboard.loadingMore}
              className="mt-7"
              onClick={dashboard.loadMore}>
              Load more
            </Button>
          )}
        </section>
      )}
    </main>
  );
}
