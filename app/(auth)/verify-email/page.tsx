import { redirect } from "next/navigation";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { VerificationForm } from "@/features/auth/components/verification-form";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { getCreatorSession } from "@/lib/auth/session";
import { safeReturnTo } from "@/features/auth/utils/redirect";

export const metadata = { title: "Verify your email" };

/** Neither a query flag nor a successful callback alone proves verification. */
export default async function VerifyEmailPage({
  searchParams,
}: PageProps<"/verify-email">) {
  const params = await searchParams;
  const session = await getCreatorSession();
  const returnTo = safeReturnTo(params.returnTo);

  if (session?.user.emailVerified === true) redirect(returnTo);

  return (
    <AuthShell
      title={session ? "Check your inbox." : "Verify your email."}
      description={
        session
          ? "Enter your verification code below."
          : "Enter the email used to create your account, then enter its verification code."
      }>
      <VerificationForm
        returnTo={returnTo}
        initialEmail={session?.user.email}
        invalidLink={!!params.error}
      />
      {session && (
        <div className="mt-6 border-t border-border pt-6">
          <SignOutButton />
        </div>
      )}
    </AuthShell>
  );
}
