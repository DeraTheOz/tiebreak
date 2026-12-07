import Link from "next/link";

export const metadata = { title: "Demo preview" };

export default function DemoPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-5 py-16 sm:px-8">
      <Link href="/" className="font-display text-2xl text-brand">
        Tiebreak
      </Link>
      <div className="mt-10 rounded-card border border-border bg-surface p-7 sm:p-10">
        <p className="text-sm font-extrabold uppercase tracking-wider text-highlight">
          Demo preview
        </p>
        <h1 className="mt-3 text-4xl">The interactive demo is on its way.</h1>
        <p className="mt-5 text-muted">
          The full guest workspace arrives in a later milestone. It will be
          separate from real polls. For now, you can create a real poll with a
          creator account.
        </p>
        <Link
          href="/sign-up"
          className="mt-7 inline-flex min-h-11 items-center rounded-control bg-brand px-6 font-bold text-on-accent">
          Get started
        </Link>
      </div>
    </main>
  );
}
