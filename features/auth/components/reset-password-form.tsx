"use client";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { PasswordField } from "./password-field";
import { useResetPassword } from "../hooks/use-reset-password";

export function ResetPasswordForm() {
  const {
    email,
    register,
    errors,
    error,
    resendError,
    pending,
    resending,
    busy,
    remainingSeconds,
    resendCode,
    onSubmit,
  } = useResetPassword();

  if (!email) return <p role="status">Opening your reset form…</p>;

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="space-y-5"
      aria-busy={busy}>
      <TextField
        id="email"
        label="Email address"
        type="email"
        value={email}
        readOnly
      />
      <TextField
        id="otp"
        label="Reset code"
        autoComplete="one-time-code"
        inputMode="numeric"
        {...register("otp")}
        error={errors.otp?.message}
        disabled={busy}
      />
      <div className="text-sm">
        <span>Didn’t get the code? </span>
        <button
          type="button"
          onClick={resendCode}
          disabled={busy || remainingSeconds > 0}
          className="min-h-11 font-bold underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60">
          {resending
            ? "Sending..."
            : remainingSeconds > 0
              ? `Resend in ${remainingSeconds}s`
              : "Resend code"}
        </button>
      </div>
      {resendError && (
        <p role="alert" className="text-danger">
          {resendError}
        </p>
      )}
      <PasswordField
        id="password"
        label="New password"
        autoComplete="new-password"
        hint="Use 8–128 characters."
        {...register("password")}
        error={errors.password?.message}
        disabled={busy}
      />

      <PasswordField
        id="confirmPassword"
        label="Confirm password"
        autoComplete="new-password"
        {...register("confirmPassword")}
        error={errors.confirmPassword?.message}
        disabled={busy}
      />

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      <Button
        type="submit"
        pending={pending}
        disabled={busy}
        className="w-full">
        {pending ? "Resetting password…" : "Reset password"}
      </Button>
    </form>
  );
}
