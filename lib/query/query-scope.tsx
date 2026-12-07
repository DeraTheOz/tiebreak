"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { useState, type ReactNode } from "react";
import { createQueryClient } from "@/lib/query/create-query-client";

/** Own one cache per mounted scope; never share a module-level server cache. */
export function QueryScope({ children, devtools = false }: { children: ReactNode; devtools?: boolean }) {
  const [client] = useState(createQueryClient);
  return <QueryClientProvider client={client}>
    {children}
    {devtools && process.env.NODE_ENV === "development" && <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-right" />}
  </QueryClientProvider>;
}
