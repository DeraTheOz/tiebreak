import type { ReactNode } from "react";
import { requireVerifiedCreator } from "@/lib/auth/session";
import { QueryProvider } from "@/lib/query/query-provider";

/** Partition private query caches by the canonical, non-secret managed user subject. */
export async function CreatorBoundary({ children }: { children: ReactNode }) {
  const creator = await requireVerifiedCreator();

  return (
    <QueryProvider cacheScope={`creator:${creator.id}`} devtools>
      {children}
    </QueryProvider>
  );
}
