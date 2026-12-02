"use client";

import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { PasswordField } from "./password-field";
import { AuthShell } from "./auth-shell";
import { VerificationForm } from "./verification-form";
import { useCredentialForm } from "../hooks/use-credential-form";

export function CredentialForm({
  mode,
  returnTo,
  initialError,
}: {
  mode: "sign-in" | "sign-up";
  returnTo: string;
  initialError?: boolean;
}) {
  const {
    register,
    errors,
    pending,
    credentialsPending,
    googlePending,
    error,
    signingUp,
    registeredEmail,
    google,
    onSubmit,
    signInHref,
    verificationHref,
  } = useCredentialForm({ mode, returnTo, initialError });

  if (signingUp && registeredEmail)
    return (
      <AuthShell
        title="Check your inbox."
        description={
          <>
            We&apos;ve sent a verification code to{" "}
            <span className="break-all font-bold text-white">
              {registeredEmail}
            </span>
            . Enter it below to verify your account.
          </>
        }>
        <VerificationForm
          returnTo="/dashboard"
          initialEmail={registeredEmail}
        />
      </AuthShell>
    );

  return (
    <AuthShell
      title={signingUp ? "Let’s get your crew together." : "Welcome back."}
      description={
        signingUp
          ? "Create an account for your creator workspace. Verify your email to get started."
          : "Sign in to your creator workspace."
      }>
      <form
        noValidate
        onSubmit={onSubmit}
        className="space-y-5"
        aria-busy={pending}>
        {signingUp && (
          <TextField
            id="name"
            label="Your name"
            autoComplete="name"
            {...register("name")}
            error={errors.name?.message}
            disabled={pending}
          />
        )}

        <TextField
          id="email"
          label="Email address"
          type="email"
          autoComplete="email"
          {...register("email")}
          error={errors.email?.message}
          disabled={pending}
        />

        <PasswordField
          id="password"
          label="Password"
          autoComplete={signingUp ? "new-password" : "current-password"}
          hint={signingUp ? "Use 8–128 characters." : undefined}
          {...register("password")}
          error={errors.password?.message}
          disabled={pending}
        />

        {signingUp && (
          <PasswordField
            id="confirmPassword"
            label="Confirm password"
            autoComplete="new-password"
            {...register("confirmPassword")}
            error={errors.confirmPassword?.message}
            disabled={pending}
          />
        )}

        {!signingUp && (
          <Link
            href="/forgot-password"
            className="inline-flex min-h-11 items-center underline underline-offset-4">
            Forgot password?
          </Link>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-control border border-danger p-3 text-danger">
            {error}
          </p>
        )}

        <Button type="submit" pending={credentialsPending} disabled={pending} className="w-full">
          {credentialsPending ? "Please wait…" : signingUp ? "Create account" : "Sign in"}
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-sm text-muted">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>

      <Button
        variant="secondary"
        pending={googlePending}
        disabled={pending}
        className="w-full"
        onClick={google}>
        <Image
          src="/google.svg"
          alt=""
          width={20}
          height={20}
          aria-hidden="true"
        />
        Continue with Google
      </Button>

      <p className="mt-6 text-sm text-muted">
        {signingUp ? "Already have an account? " : "New to Tiebreak? "}
        <Link
          className="text-foreground underline underline-offset-4"
          href={signingUp ? signInHref : "/sign-up"}>
          {signingUp ? "Sign in" : "Create an account"}
        </Link>
      </p>

      <Link
        href={verificationHref}
        className="mt-3 inline-flex min-h-11 items-center text-sm underline underline-offset-4">
        Need to verify your email?
      </Link>
    </AuthShell>
  );
}
