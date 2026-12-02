"use client";

import { AuthShell } from "@/features/auth/components/auth-shell";
import { RetryButton } from "@/components/ui/retry-button";

/** Never render raw Next/provider errors or mislabel outages as a signed-out session. */
export default function AuthError({ reset }: { reset: () => void }) {
  return (
    <AuthShell
      title="A little interruption."
      description="Authentication is temporarily unavailable. Please try again shortly.">
      <RetryButton onRetry={reset} />
    </AuthShell>
  );
}
