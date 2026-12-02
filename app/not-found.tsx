import Link from "next/link";
import { Card } from "@/components/ui/card";

export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-10">
      <Card className="w-full max-w-lg p-8 text-center sm:p-10">
        <p className="font-display text-lg text-highlight">404</p>
        <h1 className="mt-3 text-3xl font-medium">That page isn’t here.</h1>
        <p className="mt-4 text-muted">Check the address or head back to the start.</p>
        <Link
          href="/"
          className="mt-7 inline-flex min-h-11 items-center rounded-control bg-brand px-5 font-bold text-on-accent hover:bg-brand-hover">
          Go home
        </Link>
      </Card>
    </main>
  );
}
