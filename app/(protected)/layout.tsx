import { Suspense, type ReactNode } from "react";
import { LoadingState } from "@/components/ui/loading-state";
import { CreatorBoundary } from "./creator-boundary";

export const metadata = {
  robots: { index: false, follow: false },
};

/** Stream the guard while keeping all private children inside its verified cache scope. */
export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingState label="Checking your session…" />}>
      <CreatorBoundary>{children}</CreatorBoundary>
    </Suspense>
  );
}
