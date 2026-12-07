"use client";

import { useRef, useState, useTransition } from "react";
import toast from "react-hot-toast";

/** Report success only after the browser confirms clipboard or native sharing. */
export function useSharePoll(url: string, question: string) {
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);

  function copy() {
    if (busy.current) return;
    busy.current = true;
    startTransition(async () => {
      try {
        await navigator.clipboard.writeText(url);
        setMessage("Poll link copied.");
        toast.success("Poll link copied.");
      } catch {
        setMessage("Copy failed. Select the link below to copy it manually.");
        toast.error("Copy failed. Use the link on this page.");
      } finally {
        busy.current = false;
      }
    });
  }

  function share() {
    if (busy.current || typeof navigator.share !== "function") return;
    busy.current = true;
    startTransition(async () => {
      try {
        await navigator.share({ title: question, url });
        setMessage("Sharing options opened.");
        toast.success("Sharing options opened.");
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setMessage("Sharing was unavailable. Copy the link instead.");
          toast.error("Sharing was unavailable. Copy the link instead.");
        }
      } finally {
        busy.current = false;
      }
    });
  }

  return {
    copy,
    share,
    message,
    pending,
    canNativeShare:
      typeof navigator !== "undefined" && typeof navigator.share === "function",
  };
}
