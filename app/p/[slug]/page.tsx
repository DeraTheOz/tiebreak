import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicPollPreview } from "@/features/polls/services/public-poll-preview.service";

export const instant = false;

export default async function PublicPollPage({ params }: PageProps<"/p/[slug]">) {
  const { slug } = await params;
  const poll = await getPublicPollPreview(slug);
  if (!poll) notFound();
  return <main className="mx-auto w-full max-w-2xl px-5 py-12 sm:px-8">
    <Link href="/" className="font-display text-2xl text-brand">Tiebreak</Link>
    <p className="mt-10 text-sm font-extrabold uppercase tracking-wider text-success">Poll preview</p>
    <h1 className="mt-3 wrap-break-word text-4xl">{poll.question}</h1>
    {poll.description && <p className="mt-4 whitespace-pre-wrap text-muted">{poll.description}</p>}
    <div className="mt-8 grid gap-3">{poll.options.map((option) => <div key={option.position} className="rounded-control border border-border bg-surface px-5 py-4">{option.label}</div>)}</div>
    <div className="mt-8 rounded-card border border-border bg-surface p-6"><h2 className="text-2xl">Voting is coming soon</h2><p className="mt-2 text-muted">This link is ready to share. Voting and results will become available in the next milestone. No vote can be submitted from this page yet.</p></div>
  </main>;
}
