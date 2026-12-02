import { CredentialForm } from "@/features/auth/components/credential-form";
import { redirectAuthenticated } from "@/lib/auth/session";
import { safeReturnTo } from "@/features/auth/utils/redirect";

export const metadata = { title: "Sign in" };

/** Returning creators may resume only a validated workspace destination. */
export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  const params = await searchParams;
  await redirectAuthenticated(params.returnTo);

  return (
    <CredentialForm
      mode="sign-in"
      returnTo={safeReturnTo(params.returnTo)}
      initialError={!!params.error}
    />
  );
}
