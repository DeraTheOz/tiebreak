"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { useForgotPassword } from "../hooks/use-forgot-password";

export function ForgotPasswordForm() {
  const { register, errors, error, pending, onSubmit } =
    useForgotPassword();

  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="space-y-5"
      aria-busy={pending}>
      <TextField
        id="email"
        label="Email address"
        type="email"
        autoComplete="email"
        {...register("email")}
        error={errors.email?.message}
        disabled={pending}
      />

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      <Button type="submit" pending={pending} className="w-full">
        {pending ? "Sending request…" : "Send reset code"}
      </Button>

      <Link
        href="/sign-in"
        className="inline-flex min-h-11 items-center underline">
        Back to sign in
      </Link>
    </form>
  );
}
