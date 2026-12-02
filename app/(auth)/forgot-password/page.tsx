import { AuthShell } from "@/features/auth/components/auth-shell";
import { ForgotPasswordForm } from "@/features/auth/components/forgot-password-form";
import { redirectAuthenticated } from "@/lib/auth/session";

export const metadata = { title: "Forgot password" };

/** Recovery is provider-managed; no account-existence details are displayed. */
export default async function ForgotPasswordPage() {
  await redirectAuthenticated();

  return (
    <AuthShell
      title="Let’s get you back in."
      description="Enter your email to request a password reset code.">
      <ForgotPasswordForm />
    </AuthShell>
  );
}
