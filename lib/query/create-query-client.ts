import { QueryClient } from "@tanstack/react-query";

/**
 * Create a cache for one request or mounted identity boundary so users never
 * share server state through a module-level QueryClient.
 */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchIntervalInBackground: false },
      mutations: { retry: false },
    },
  });
}
