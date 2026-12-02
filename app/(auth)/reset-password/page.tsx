import { AuthShell } from "@/features/auth/components/auth-shell";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export const metadata = { title: "Reset password" };

/** A recovery code can be entered even if another session exists in this browser. */
export default function ResetPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      description="Enter the code from your email and choose a new password.">
      <ResetPasswordForm />
    </AuthShell>
  );
}
