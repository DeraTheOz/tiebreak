"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type SubmitEvent,
} from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { emailFormSchema, otpFormSchema } from "../schemas/auth";
import { authErrorMessage } from "../utils/errors";
import { safeReturnTo } from "../utils/redirect";
import { sendVerificationCode, verifyEmail } from "../mutations/auth.mutations";

/**
 * Coordinate code requests and verification while the callback remains the
 * final check of the managed session's verified status.
 * @param options - Verification context from the route.
 * @param options.returnTo - Requested workspace path, validated before navigation.
 * @param options.initialEmail - Locks the address when verification follows registration.
 * @param options.invalidLink - Shows recovery guidance for a rejected verification link.
 */
export function useEmailVerification({
  returnTo,
  initialEmail = "",
  invalidLink = false,
}: {
  returnTo: string;
  initialEmail?: string;
  invalidLink?: boolean;
}) {
  const busy = useRef(false);
  const queryClient = useQueryClient();
  const [email, setEmail] = useState(initialEmail);
  const [transitionPending, startTransition] = useTransition();
  const [activeOperation, setActiveOperation] = useState<
    "verify" | "resend" | null
  >(null);

  const [message, setMessage] = useState("");
  const [error, setError] = useState(
    invalidLink
      ? "That verification link is invalid or expired. Enter your email and code, or request a fresh code."
      : "",
  );

  const [verified, setVerified] = useState(false);
  const canChangeEmail = !initialEmail;

  const emailForm = useForm<{ email: string }>({
    resolver: zodResolver(emailFormSchema),
    defaultValues: { email: "" },
  });
  const codeForm = useForm<{ otp: string }>({
    resolver: zodResolver(otpFormSchema),
    defaultValues: { otp: "" },
  });

  useEffect(() => {
    function clearRestoredForm(event: PageTransitionEvent) {
      if (!event.persisted) return;
      emailForm.reset();
      codeForm.reset();
      setEmail(initialEmail);
      setMessage("");
      setError("");
      setVerified(false);
    }

    window.addEventListener("pageshow", clearRestoredForm);
    return () => window.removeEventListener("pageshow", clearRestoredForm);
  }, [emailForm, codeForm, initialEmail]);

  function selectEmail(values: { email: string }) {
    setEmail(values.email);
    setError("");
    setMessage("");
  }

  // A mistyped address can be corrected without issuing another code.
  function changeEmail() {
    if (busy.current || !canChangeEmail) return;
    setEmail("");
    codeForm.reset();
    setError("");
    setMessage("");
  }

  // This lock prevents overlapping UI requests; throttling still belongs to the provider.
  function sendCode() {
    if (busy.current || !email) return;
    busy.current = true;
    setActiveOperation("resend");
    setError("");
    setMessage("");

    startTransition(async () => {
      try {
        const result = await sendVerificationCode({
          email,
          type: "email-verification",
        });

        if (result.error) {
          setError(authErrorMessage(result.error));
          return;
        }

        setMessage(
          "If this address needs verification, a fresh code has been sent. Check your inbox and spam folder.",
        );
        toast.success("If verification is needed, a fresh code is on its way.");
      } catch (error) {
        setError(
          authErrorMessage(
            error,
            "We couldn't confirm the email request. Please try again.",
          ),
        );
      } finally {
        busy.current = false;
        setActiveOperation(null);
      }
    });
  }

  // The callback rechecks the session even after the provider accepts the OTP.
  function verify(values: { otp: string }) {
    if (busy.current || !email) return;
    busy.current = true;
    setActiveOperation("verify");
    setError("");
    setMessage("");

    startTransition(async () => {
      try {
        const result = await verifyEmail({ email, otp: values.otp });

        if (result.error) {
          setError(
            authErrorMessage(
              result.error,
              "That code is invalid, expired or already used. Request a fresh code and try again.",
            ),
          );
          return;
        }

        queryClient.clear();
        emailForm.reset();
        codeForm.reset();
        setMessage("");
        setError("");
        setVerified(true);
        toast.success("Email verified.");
        window.location.replace(
          `/auth/callback?returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`,
        );
      } catch (error) {
        setError(
          authErrorMessage(
            error,
            "Verification wasn't confirmed. The code may be invalid, expired or already used. Try again or request a fresh code.",
          ),
        );
      } finally {
        busy.current = false;
        setActiveOperation(null);
      }
    });
  }

  const callbackHref = `/auth/callback?returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`;
  const signInHref = `/sign-in?returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`;

  // Keep RHF's ref-backed submission setup inside the event handlers.
  function onEmailSubmit(event: SubmitEvent<HTMLFormElement>) {
    void emailForm.handleSubmit(selectEmail)(event);
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    void codeForm.handleSubmit(verify)(event);
  }

  return {
    email,
    canChangeEmail,
    emailRegister: emailForm.register,
    emailErrors: emailForm.formState.errors,
    otpRegister: codeForm.register,
    otpErrors: codeForm.formState.errors,
    pending: transitionPending || activeOperation !== null,
    verifyPending: activeOperation === "verify",
    resendPending: activeOperation === "resend",
    message,
    error,
    verified,
    changeEmail,
    sendCode,
    onEmailSubmit,
    onSubmit,
    callbackHref,
    signInHref,
  };
}
