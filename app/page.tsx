import { Card } from "@/components/ui/card";
import Link from "next/link";

/** Temporary foundation page; the product landing experience belongs to M04. */
export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16 sm:px-8">
      <Card className="w-full max-w-xl p-8 sm:p-12">
        <p className="font-display text-2xl font-medium text-brand">Tiebreak</p>
        <h1 className="mt-6 text-4xl font-medium sm:text-5xl">
          Make the decision together.
        </h1>
        <p className="mt-6 text-lg text-muted">
          A little less back-and-forth. A decision everyone can be part of.
        </p>
        <p className="mt-8 border-t border-border pt-6 text-sm text-muted">
          Tiebreak is taking shape. Polling will be available in a future update.
        </p>
        <nav aria-label="Creator account" className="mt-5 flex flex-wrap gap-5">
          <Link href="/sign-up" className="inline-flex min-h-11 items-center underline">Create an account</Link>
          <Link href="/sign-in" className="inline-flex min-h-11 items-center underline">Sign in</Link>
        </nav>
      </Card>
    </main>
  );
}
