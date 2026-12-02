"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "./button";

/**
 * Keep a route retry blocked while React re-renders the failed segment.
 * @param props - Retry control supplied by the surrounding error boundary.
 * @param props.onRetry - Retry callback from the surrounding error boundary.
 */
export function RetryButton({ onRetry }: { onRetry: () => void | Promise<void> }) {
  const [transitionPending, startTransition] = useTransition();
  const [requested, setRequested] = useState(false);
  const busy = useRef(false);

  function retry() {
    if (busy.current || transitionPending) return;
    busy.current = true;
    setRequested(true);
    startTransition(async () => {
      try {
        await onRetry();
      } finally {
        busy.current = false;
        setRequested(false);
      }
    });
  }

  const pending = requested || transitionPending;

  return (
    <Button onClick={retry} pending={pending}>
      {pending ? "Trying again…" : "Try again"}
    </Button>
  );
}
