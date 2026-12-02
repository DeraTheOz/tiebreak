"use client";

import { authClient } from "@/lib/auth/client";

// Call the SDK directly so passwords and recovery codes stay out of TanStack mutation caches.
// Feature hooks coordinate validation, pending state and navigation.

export function signUpWithEmail(input: { name: string; email: string; password: string }) {
  return authClient.signUp.email(input);
}

export function signInWithEmail(input: { email: string; password: string }) {
  return authClient.signIn.email(input);
}

/**
 * Leave the browser OAuth redirect and cookie exchange to the managed SDK.
 * @param input - App callback URLs assembled by the credential hook and checked by the auth proxy.
 */
export function signInWithGoogle(input: {
  provider: "google";
  callbackURL: string;
  newUserCallbackURL: string;
  errorCallbackURL: string;
}) {
  return authClient.signIn.social(input);
}

/** Send a new verification code after the user chooses to resend. */
export function sendVerificationCode(input: { email: string; type: "email-verification" }) {
  return authClient.emailOtp.sendVerificationOtp(input);
}

export function verifyEmail(input: { email: string; otp: string }) {
  return authClient.emailOtp.verifyEmail(input);
}

export function requestPasswordReset(input: { email: string; type: "forget-password" }) {
  return authClient.emailOtp.sendVerificationOtp(input);
}

export function resetPassword(input: { email: string; otp: string; password: string }) {
  return authClient.emailOtp.resetPassword(input);
}

export function signOutSession() {
  return authClient.signOut();
}
