"use client";

import type { ReactNode } from "react";
import { QueryScope } from "@/lib/query/query-scope";

type QueryProviderProps = {
  children: ReactNode;
  /** Non-secret identity/cache epoch; change on auth or guest identity transitions. */
  cacheScope: string;
  devtools?: boolean;
};

/** Remount the cache boundary before rendering data for a different identity. */
export function QueryProvider({ children, cacheScope, devtools = false }: QueryProviderProps) {
  return <QueryScope key={cacheScope} devtools={devtools}>{children}</QueryScope>;
}
