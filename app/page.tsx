import Link from "next/link";
import { Suspense } from "react";
import { BrandLogo } from "@/components/ui/brand-logo";
import { LandingCreatorLink } from "./landing-creator-link";
import { MobileMenu } from "@/features/marketing/components/mobile-menu";

const primaryClass = "inline-flex min-h-12 items-center justify-center rounded-control bg-brand px-7 py-3 font-bold text-on-accent hover:bg-brand-hover";
const accountClass = "inline-flex min-h-11 items-center hover:text-brand";

export default function Home() {
  return (
    <>
      <header className="border-b border-border px-5 py-4 sm:px-8"><div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
        <BrandLogo priority />
        <div className="flex items-center gap-3"><MobileMenu /><nav aria-label="Main navigation" className="flex flex-wrap items-center justify-end gap-x-5 text-sm font-bold sm:text-base">
          <a href="#how-it-works" className="hidden min-h-11 items-center hover:text-brand sm:inline-flex">How it works</a>
          <a href="#features" className="hidden min-h-11 items-center hover:text-brand sm:inline-flex">Features</a>
          <Suspense fallback={<Link href="/sign-in" className={accountClass}>Sign in</Link>}><LandingCreatorLink kind="account" className={accountClass} /></Suspense>
        </nav></div>
      </div></header>
      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:py-24">
          <div><p className="text-sm font-extrabold uppercase tracking-widest text-highlight">Group decisions, settled</p>
            <h1 className="mt-5 text-5xl font-medium sm:text-6xl">Stop going back and forth. <span className="text-brand">Make the call together.</span></h1>
            <p className="mt-6 max-w-xl text-lg text-muted">Create a poll, share one link, and let everyone have a say. Your voters never need an account.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row"><Suspense fallback={<Link href="/sign-up" className={primaryClass}>Get started</Link>}><LandingCreatorLink kind="create" className={primaryClass} /></Suspense><Link href="/demo" className="inline-flex min-h-12 items-center justify-center rounded-control border border-border px-7 py-3 font-bold text-muted hover:bg-surface">Explore demo preview</Link></div>
            <p className="mt-4 text-sm text-muted">No account needed to vote in a shared poll.</p>
          </div>
          <div aria-label="Illustrative poll preview" className="rounded-card border border-border bg-surface p-6 sm:p-8"><p className="text-sm font-bold uppercase tracking-wider text-success">Sample poll preview</p><h2 className="mt-5 text-3xl">Where should we go this weekend?</h2><p className="mt-2 text-muted">Pick one. Everyone gets a say.</p><div className="mt-7 grid gap-3">{["Beach day", "Movie night", "Try somewhere new"].map((option, index) => <div key={option} className={`rounded-control border px-5 py-4 font-bold ${index === 0 ? "border-highlight bg-surface-elevated text-highlight" : "border-border"}`}>{option}</div>)}</div><p className="mt-6 text-sm text-muted">A sample of what your group will see.</p></div>
        </section>
        <section aria-label="Why Tiebreak" className="border-y border-border bg-surface px-5 py-6 sm:px-8"><div className="mx-auto grid max-w-6xl gap-4 text-center font-bold sm:grid-cols-3"><p>No voter accounts</p><p>One link to share</p><p>Everyone gets a say</p></div></section>
        <section id="how-it-works" className="mx-auto max-w-6xl px-5 py-20 sm:px-8"><p className="text-sm font-extrabold uppercase tracking-wider text-highlight">Simple from the start</p><h2 className="mt-3 text-4xl">How it works</h2><div className="mt-9 grid gap-5 md:grid-cols-3">{[["01", "Create", "Set a question, choices, and voting rules."], ["02", "Share", "Send one poll link to your group."], ["03", "Decide", "Watch votes come in and reveal the result."]].map(([number, title, description]) => <article key={number} className="rounded-card border border-border bg-surface p-6"><p className="font-display text-3xl text-brand">{number}</p><h3 className="mt-5 text-2xl">{title}</h3><p className="mt-2 text-muted">{description}</p></article>)}</div></section>
        <section id="features" className="bg-surface px-5 py-20 sm:px-8"><div className="mx-auto max-w-6xl"><h2 className="text-4xl">A poll that fits your group</h2><div className="mt-8 grid gap-8 md:grid-cols-3"><div><h3 className="text-2xl text-highlight">Flexible voting</h3><p className="mt-3 text-muted">Choose one option or several, and decide whether votes can change.</p></div><div><h3 className="text-2xl text-success">More voices</h3><p className="mt-3 text-muted">Let voters suggest options. You approve what joins the poll.</p></div><div><h3 className="text-2xl text-brand">A proper finish</h3><p className="mt-3 text-muted">Reveal the result with Showdown, or settle a tie with a runoff.</p></div></div></div></section>
        <section className="mx-auto max-w-6xl px-5 py-20 text-center sm:px-8"><h2 className="text-4xl">Ready to settle it?</h2><p className="mt-4 text-muted">Your next group decision starts with one question.</p><div className="mt-7"><Suspense fallback={<Link href="/sign-up" className={primaryClass}>Get started</Link>}><LandingCreatorLink kind="create" className={primaryClass} /></Suspense></div></section>
      </main>
      <footer className="border-t border-border px-5 py-8 text-sm text-muted sm:px-8"><div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4"><p>Tiebreak · Make the decision together.</p><div className="flex gap-5"><a href="#how-it-works" className="underline">How it works</a><Suspense fallback={<Link href="/sign-in" className="underline">Sign in</Link>}><LandingCreatorLink kind="account" className="underline" /></Suspense></div></div></footer>
    </>
  );
}
