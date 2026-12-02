"use client";
import { ErrorState } from "@/components/ui/error-state";

/** Keep private details and raw provider errors out of workspace fallbacks. */
export default function ProtectedError({ reset }: { reset: () => void }) {
  return (
    <ErrorState
      title="We couldn’t open your workspace."
      description="Please try again to continue."
      onRetry={reset}
    />
  );
}
