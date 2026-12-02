"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useEmailVerification } from "../hooks/use-email-verification";

export function VerificationForm({
  returnTo,
  initialEmail = "",
  invalidLink = false,
}: {
  returnTo: string;
  initialEmail?: string;
  invalidLink?: boolean;
}) {
  const {
    email,
    canChangeEmail,
    emailRegister,
    emailErrors,
    otpRegister,
    otpErrors,
    pending,
    verifyPending,
    resendPending,
    message,
    error,
    verified,
    changeEmail,
    sendCode,
    onEmailSubmit,
    onSubmit,
    callbackHref,
    signInHref,
  } = useEmailVerification({ returnTo, initialEmail, invalidLink });

  if (verified)
    return (
      <div className="space-y-5">
        <p role="status" className="text-success">
          Your email is verified. You’re ready to continue.
        </p>

        <a
          className="inline-flex min-h-11 items-center underline"
          href={callbackHref}>
          Continue to dashboard
        </a>

        <p className="text-sm text-muted">
          If your session wasn’t established, we’ll ask you to sign in.
        </p>
      </div>
    );

  if (!email)
    return (
      <form noValidate onSubmit={onEmailSubmit} className="space-y-5">
        <TextField
          id="email"
          label="Email used to create your account"
          type="email"
          autoComplete="email"
          {...emailRegister("email")}
          error={emailErrors.email?.message}
        />

        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}

        <Button type="submit" className="w-full">
          Continue
        </Button>

        <Link
          className="inline-flex min-h-11 items-center underline"
          href={signInHref}>
          Back to sign in
        </Link>
      </form>
    );

  return (
    <div className="space-y-5">
      {canChangeEmail && (
        <Button variant="secondary" onClick={changeEmail} disabled={pending}>
          Use a different email
        </Button>
      )}

      <form
        noValidate
        onSubmit={onSubmit}
        className="space-y-5"
        aria-busy={pending}>
        <TextField
          id="otp"
          label="Verification code"
          autoComplete="one-time-code"
          inputMode="numeric"
          {...otpRegister("otp")}
          error={otpErrors.otp?.message}
          disabled={pending}
          hint="Enter the code from your most recent verification email."
        />

        {message && (
          <p role="status" className="text-success">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}

        <Button
          type="submit"
          pending={verifyPending}
          disabled={pending}
          className="w-full">
          {verifyPending ? "Please wait…" : "Verify email"}
        </Button>
      </form>

      <Button
        variant="secondary"
        onClick={sendCode}
        pending={resendPending}
        disabled={pending}
        className="w-full">
        Resend code
      </Button>

      <Link
        className="inline-flex min-h-11 items-center underline"
        href={signInHref}>
        Back to sign in
      </Link>
    </div>
  );
}
