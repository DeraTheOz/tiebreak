import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

export function AuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col items-center px-5 py-8 sm:py-14">
      <Link
        href="/"
        className="mb-8 inline-flex min-h-11 items-center font-display text-3xl font-medium text-brand">
        Tiebreak
      </Link>

      <Card className="w-full max-w-lg p-6 sm:p-10">
        <p className="mb-3 text-xs font-bold tracking-widest text-highlight">
          MAKE THE DECISION TOGETHER
        </p>
        <h1 className="text-3xl font-medium">{title}</h1>
        <p className="mb-8 mt-4 text-muted">{description}</p>

        {children}
      </Card>

      <p className="mt-6 max-w-md text-center text-sm text-muted">
        Joining a poll? Use its shared link. Voters don’t need an account.
      </p>
    </main>
  );
}
