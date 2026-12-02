import Link from "next/link";
import { Card } from "@/components/ui/card";

/** Do not reveal whether a private resource exists outside this creator's workspace. */
export default function ProtectedNotFound() {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-10">
      <Card className="w-full max-w-lg p-8 text-center sm:p-10">
        <p className="font-display text-lg text-highlight">404</p>
        <h1 className="mt-3 text-3xl font-medium">We couldn’t find that page.</h1>
        <p className="mt-4 text-muted">It may have moved or you may not have access.</p>
        <Link
          href="/dashboard"
          className="mt-7 inline-flex min-h-11 items-center rounded-control bg-brand px-5 font-bold text-on-accent hover:bg-brand-hover">
          Back to dashboard
        </Link>
      </Card>
    </main>
  );
}
