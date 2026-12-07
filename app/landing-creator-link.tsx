import Link from "next/link";
import { getCreatorSession } from "@/lib/auth/session";

type Props = { kind: "account" | "create"; className: string };

/** Keep the public page visible while the managed session determines each creator link. */
export async function LandingCreatorLink({ kind, className }: Props) {
  const session = await getCreatorSession();
  const verified = session?.user.emailVerified === true;
  const href = kind === "create"
    ? verified ? "/dashboard/polls/new" : session ? "/verify-email" : "/sign-up"
    : verified ? "/dashboard" : session ? "/verify-email" : "/sign-in";
  const label = kind === "create"
    ? verified ? "Create a poll" : "Get started"
    : verified ? "Dashboard" : session ? "Verify email" : "Sign in";
  return <Link href={href} className={className}>{label}</Link>;
}
