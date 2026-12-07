"use client";

import { useRef, useState, useTransition, type SubmitEvent } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { creatorPollKeys, fetchCreatorPolls } from "../queries/creator-polls";

/** Reads only the current creator's paginated collection and retains filter state locally. */
export function useCreatorDashboard(creatorId: string) {
  const [status, setStatus] = useState<"all" | "active" | "closed">("all");
  const [sort, setSort] = useState<"recent" | "deadline">("recent");
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [pending, startTransition] = useTransition();
  const loadingMore = useRef(false);

  const query = useInfiniteQuery({
    queryKey: creatorPollKeys.list(creatorId, status, sort, q),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      fetchCreatorPolls({ status, sort, q, cursor: pageParam, signal }),
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  function search(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setQ(searchInput.trim());
  }

  function loadMore() {
    if (!query.hasNextPage || query.isFetchingNextPage || loadingMore.current)
      return;
    loadingMore.current = true;
    startTransition(async () => {
      try {
        await query.fetchNextPage();
      } finally {
        loadingMore.current = false;
      }
    });
  }

  return {
    status,
    setStatus,
    sort,
    setSort,
    searchInput,
    setSearchInput,
    search,
    loadMore,
    polls: query.data?.pages.flatMap((page) => page.data),
    counts: query.data?.pages[0]?.meta.counts,
    hasNextPage: query.hasNextPage,
    loadingMore: pending || query.isFetchingNextPage,
    isLoading: query.isPending,
    isError: query.isError,
    error: query.error?.message,
    isRefetching: query.isRefetching,
    retry: query.refetch,
  };
}
