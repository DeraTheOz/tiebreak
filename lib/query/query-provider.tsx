"use client";

import type { ReactNode } from "react";
import { QueryScope } from "@/lib/query/query-scope";

type QueryProviderProps = {
  children: ReactNode;
  /** Non-secret identity/cache epoch; change on auth or guest identity transitions. */
  cacheScope: string;
};

/** Remount the cache boundary before rendering data for a different identity. */
export function QueryProvider({ children, cacheScope }: QueryProviderProps) {
  return <QueryScope key={cacheScope}>{children}</QueryScope>;
}
