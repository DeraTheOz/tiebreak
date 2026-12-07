"use client";

import Link from "next/link";
import { ArrowLeft, Copy, ExternalLink, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/ui/brand-logo";
import { useSharePoll } from "../hooks/use-share-poll";

type Summary = {
  question: string;
  slug: string;
  round: {
    status: "active" | "closed";
    number: number;
    closesAt: string | null;
    optionCount: number;
    identityMode: "anonymous" | "named";
    votingMode: "single" | "multiple";
  };
};

export function ShareConfirmation({
  summary,
  url,
}: {
  summary: Summary;
  url: string;
}) {
  const share = useSharePoll(url, summary.question);

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8">
      <BrandLogo href="/dashboard" />
      <p className="mt-8 text-sm font-extrabold uppercase tracking-wider text-success">
        Publication confirmed
      </p>
      <h1 className="mt-3 text-4xl sm:text-5xl">
        {summary.round.status === "active"
          ? "It’s official. Your poll is live!"
          : "Your poll is closed."}
      </h1>
      <div className="mt-8 rounded-card border border-border bg-surface p-6 sm:p-8">
        <h2 className="wrap-break-word text-3xl">{summary.question}</h2>
        <p className="mt-4 text-muted">
          Round {summary.round.number} · {summary.round.optionCount} options ·{" "}
          {summary.round.votingMode === "single"
            ? "One choice"
            : "Multiple choices"}{" "}
          · {summary.round.identityMode === "anonymous" ? "Anonymous" : "Named"}
        </p>
        <p className="mt-2 text-muted">
          {summary.round.closesAt
            ? `Closes ${new Date(summary.round.closesAt).toLocaleString()}`
            : "Manual closure"}
        </p>
      </div>
      <div className="mt-8">
        <label htmlFor="public-poll-url" className="font-bold">
          Permanent public poll link
        </label>
        <input
          id="public-poll-url"
          readOnly
          value={url}
          onFocus={(event) => event.target.select()}
          className="mt-2 min-h-12 w-full rounded-control border border-control-border bg-surface px-4"
        />
        <p className="mt-2 text-sm text-muted">
          This link stays with the poll across future rounds.
        </p>
      </div>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Button pending={share.pending} onClick={share.copy}>
          <Copy size={18} aria-hidden="true" />
          Copy poll link
        </Button>
        {share.canNativeShare && (
          <Button
            variant="secondary"
            disabled={share.pending}
            onClick={share.share}>
            <Share2 size={18} aria-hidden="true" />
            Share poll
          </Button>
        )}
        <Link
          href={`/p/${summary.slug}`}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-control-border px-5 font-bold">
          <ExternalLink size={18} aria-hidden="true" />
          View public page
        </Link>
      </div>
      <p
        role="status"
        aria-live="polite"
        className="mt-4 min-h-6 text-sm text-muted">
        {share.message}
      </p>
      <Link
        href="/dashboard"
        className="mt-8 inline-flex min-h-11 items-center gap-2 font-bold text-brand underline">
        <ArrowLeft size={18} aria-hidden="true" />
        Back to dashboard
      </Link>
    </main>
  );
}
