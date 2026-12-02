"use client";

import { useRef, useState, useTransition } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { signOutSession } from "../mutations/auth.mutations";

/** Keep the current page and cache until the provider confirms sign-out. */
export function useSignOut() {
  const queryClient = useQueryClient();
  const busy = useRef(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  // Keep the current cache and page if the provider does not confirm sign-out.
  function signOut() {
    if (busy.current) return;
    busy.current = true;
    setError("");

    startTransition(async () => {
      try {
        const { error } = await signOutSession();
        if (error) {
          setError("Sign-out wasn't confirmed. Please try again.");
          return;
        }

        queryClient.clear();
        window.location.replace("/sign-in");
      } catch {
        setError("Sign-out wasn't confirmed. Please try again.");
      } finally {
        busy.current = false;
      }
    });
  }

  return { pending, error, signOut };
}
