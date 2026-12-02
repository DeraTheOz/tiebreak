import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { LoadingState } from "@/components/ui/loading-state";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Request-bound session/search-parameter reads stream behind this boundary. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingState label="Opening your account…" />}>
      {children}
    </Suspense>
  );
}
