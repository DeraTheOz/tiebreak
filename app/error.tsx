"use client";

import { ErrorState } from "@/components/ui/error-state";

/** Catch page errors outside the auth and protected route groups. */
export default function RootError({ retry }: { retry: () => void }) {
  return (
    <ErrorState
      title="Something went wrong."
      description="We couldn’t open this page. Please try again."
      onRetry={retry}
    />
  );
}
