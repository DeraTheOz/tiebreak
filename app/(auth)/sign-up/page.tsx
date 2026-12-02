import { CredentialForm } from "@/features/auth/components/credential-form";
import { redirectAuthenticated } from "@/lib/auth/session";

export const metadata = { title: "Create an account" };

/** Registration uses the dashboard destination rather than accepting a returnTo parameter. */
export default async function SignUpPage() {
  await redirectAuthenticated();

  return <CredentialForm mode="sign-up" returnTo="/dashboard" />;
}
