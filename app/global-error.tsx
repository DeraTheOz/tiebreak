"use client";

import { ErrorState } from "@/components/ui/error-state";
import "./globals.css";

/** This boundary replaces the root layout, so it supplies its own document shell. */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <ErrorState
          title="Something went wrong."
          description="We couldn’t open Tiebreak. Please try again."
          onRetry={retry}
        />
      </body>
    </html>
  );
}
