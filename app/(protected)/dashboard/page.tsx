import { Card } from "@/components/ui/card";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { requireVerifiedCreator } from "@/lib/auth/session";

export const metadata = { title: "Dashboard" };

// The layout's auth redirect can prevent instant validation from reaching this page.
// Remove this workaround when https://github.com/vercel/next.js/issues/98711 is resolved.
export const instant = false;

/** M02 destination only; dashboard aggregates and poll tools belong to M04. */
export default async function DashboardPage() {
  const creator = await requireVerifiedCreator();
  return (
    <main className="flex flex-1 items-center justify-center p-5 sm:p-12">
      <Card className="w-full max-w-xl p-7 sm:p-10">
        <p className="font-display text-2xl text-brand">Tiebreak</p>
        <h1 className="mt-5 wrap-break-word text-4xl font-medium">
          Welcome, {creator.name}.
        </h1>
        <p className="mt-5 text-success">
          You’re signed in with a verified email.
        </p>
        <p className="mb-8 mt-3 text-muted">
          Your creator workspace is ready. Poll tools are coming in a future
          update.
        </p>
        <SignOutButton />
      </Card>
    </main>
  );
}
