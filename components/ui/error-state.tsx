"use client";

import Link from "next/link";
import { Card } from "./card";
import { RetryButton } from "./retry-button";

type ErrorStateProps = {
  title: string;
  description: string;
  onRetry: () => void;
};

/** Error details stay in logs; this fallback offers a safe retry and way home. */
export function ErrorState({ title, description, onRetry }: ErrorStateProps) {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-10">
      <Card className="w-full max-w-lg p-8 text-center sm:p-10">
        <p className="font-display text-lg text-highlight">Tiebreak</p>
        <h1 className="mt-4 text-3xl font-medium">{title}</h1>
        <p className="mt-4 text-muted">{description}</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <RetryButton onRetry={onRetry} />
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-control border border-control-border bg-surface px-5 font-bold text-foreground hover:bg-surface-elevated">
            Go home
          </Link>
        </div>
      </Card>
    </main>
  );
}
