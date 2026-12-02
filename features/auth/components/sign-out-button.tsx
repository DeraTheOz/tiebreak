"use client";

import { Button } from "@/components/ui/button";
import { useSignOut } from "../hooks/use-sign-out";

export function SignOutButton() {
  const { pending, error, signOut } = useSignOut();

  return (
    <div className="space-y-3">
      <Button variant="secondary" pending={pending} onClick={signOut}>
        {pending ? "Signing out…" : "Sign out"}
      </Button>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
