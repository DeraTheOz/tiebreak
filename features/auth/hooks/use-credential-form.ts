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
import { signInSchema, signUpFormSchema } from "../schemas/auth";
import { authErrorMessage } from "../utils/errors";
import { safeReturnTo } from "../utils/redirect";
import {
  signUpWithEmail,
  signInWithEmail,
  signInWithGoogle,
} from "../mutations/auth.mutations";

type Values = {
  name?: string;
  email: string;
  password: string;
  confirmPassword?: string;
};

/**
 * Keep credential and Google sign-in requests mutually exclusive, and clear the
 * previous identity's query cache before entering the verified-session gate.
 * @param options - Form mode and navigation context.
 * @param options.mode - Selects registration or sign-in validation and submission.
 * @param options.returnTo - Requested workspace path; navigation validates it again.
 * @param options.initialError - Shows a safe message after an unsuccessful OAuth callback.
 */
export function useCredentialForm({
  mode,
  returnTo,
  initialError,
}: {
  mode: "sign-in" | "sign-up";
  returnTo: string;
  initialError?: boolean;
}) {
  const signingUp = mode === "sign-up";
  const busy = useRef(false);
  const queryClient = useQueryClient();
  const [transitionPending, startTransition] = useTransition();
  const [activeOperation, setActiveOperation] = useState<
    "credentials" | "google" | null
  >(null);
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [error, setError] = useState(
    initialError ? "Authentication wasn't completed. Please try again." : "",
  );
  const {
    register,
    handleSubmit,
    reset,
    resetField,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(signingUp ? signUpFormSchema : signInSchema),
    mode: "onTouched",
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });

  useEffect(() => {
    function clearRestoredForm(event: PageTransitionEvent) {
      if (!event.persisted) return;
      reset();
      setRegisteredEmail("");
      setError("");
    }

    window.addEventListener("pageshow", clearRestoredForm);
    return () => window.removeEventListener("pageshow", clearRestoredForm);
  }, [reset]);

  // Clear the previous identity's cache before a full navigation rechecks the session.
  function finish(path: string) {
    queryClient.clear();
    window.location.replace(path);
  }

  // Failed requests leave form values intact so the user can retry.
  function submit(values: Values) {
    if (busy.current) return;
    busy.current = true;
    setActiveOperation("credentials");
    setError("");

    startTransition(async () => {
      try {
        const result = signingUp
          ? await signUpWithEmail({
              name: values.name!,
              email: values.email,
              password: values.password,
            })
          : await signInWithEmail({
              email: values.email,
              password: values.password,
            });

        if (result.error) {
          setError(
            authErrorMessage(
              result.error,
              signingUp
                ? "We couldn't confirm registration. Try again, sign in, or recover your password."
                : "Sign-in wasn't completed. Check your details or recover your password.",
            ),
          );
          return;
        }
        resetField("password");
        if (signingUp) resetField("confirmPassword");

        if (signingUp) {
          // Neon sends the first code at sign-up; keep the address for this tab's code step.
          setRegisteredEmail(values.email);
          toast.success("Account created. Check your inbox for the verification code.");
        } else {
          reset();
          finish(
            `/auth/callback?returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`,
          );
        }
      } catch (error) {
        setError(
          authErrorMessage(
            error,
            signingUp
              ? "We couldn't confirm registration. Try again, sign in, or recover your password."
              : "Sign-in wasn't completed. Check your details or recover your password.",
          ),
        );
      } finally {
        busy.current = false;
        setActiveOperation(null);
      }
    });
  }

  // Google and email share this lock so their authentication requests cannot overlap.
  function google() {
    if (busy.current) return;
    busy.current = true;
    setActiveOperation("google");
    setError("");

    startTransition(async () => {
      try {
        const result = await signInWithGoogle({
          provider: "google",
          callbackURL: `${window.location.origin}/auth/callback?returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`,
          newUserCallbackURL: `${window.location.origin}/auth/callback`,
          errorCallbackURL: `${window.location.origin}/sign-in?error=oauth`,
        });

        if (result.error) setError(authErrorMessage(result.error));
        else {
          reset();
          queryClient.clear();
        }
      } catch (error) {
        setError(authErrorMessage(error));
      } finally {
        busy.current = false;
        setActiveOperation(null);
      }
    });
  }

  const signInHref = `/sign-in?returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`;
  const verificationHref = `/verify-email?returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`;

  // Keep RHF's ref-backed submission setup inside the event handler.
  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    void handleSubmit(submit)(event);
  }

  return {
    register,
    errors,
    pending: transitionPending || activeOperation !== null,
    credentialsPending: activeOperation === "credentials",
    googlePending: activeOperation === "google",
    error,
    signingUp,
    registeredEmail,
    google,
    onSubmit,
    signInHref,
    verificationHref,
  };
}
