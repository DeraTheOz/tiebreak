"use client";

import { Button } from "@/components/ui/button";
import { useSharePoll } from "../hooks/use-share-poll";

export function CopyPollLinkButton({
  url,
  question,
}: {
  url: string;
  question: string;
}) {
  const share = useSharePoll(url, question);

  return (
    <div>
      <Button
        variant="secondary"
        pending={share.pending}
        onClick={share.copy}
        aria-label={`Copy link for ${question}`}>
        Copy link
      </Button>
      <p role="status" aria-live="polite" className="mt-2 text-sm text-muted">
        {share.message}
      </p>
      {share.message.startsWith("Copy failed") && (
        <input
          readOnly
          aria-label="Poll link for manual copying"
          value={url}
          onFocus={(event) => event.target.select()}
          className="w-full rounded-control border border-control-border bg-surface px-3 py-2"
        />
      )}
    </div>
  );
}
