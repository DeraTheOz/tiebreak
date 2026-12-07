"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  useSyncExternalStore,
  type SubmitEvent,
} from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { emailSchema, resetPasswordSchema } from "../schemas/auth";
import { authErrorMessage } from "../utils/errors";
import { requestPasswordReset, resetPassword } from "../mutations/auth.mutations";
import { resetEmailKey } from "../utils/reset-email";

type ResetValues = { otp: string; password: string; confirmPassword: string };
const resendDelayMs = 30_000;

function readRecoveryEmail() {
  const storedEmail = sessionStorage.getItem(resetEmailKey);
  return storedEmail && emailSchema.safeParse(storedEmail).success
    ? storedEmail
    : "";
}

// The address is written before navigation; a server snapshot keeps hydration consistent.
function subscribeRecoveryEmail() {
  return () => {};
}

/**
 * Keep recovery credentials out of URLs and query caches. A successful reset
 * clears the tab-scoped address before returning to sign-in.
 */
export function useResetPassword() {
  const email = useSyncExternalStore(
    subscribeRecoveryEmail,
    readRecoveryEmail,
    () => "",
  );
  const [error, setError] = useState("");
  const [resendError, setResendError] = useState("");
  const [transitionPending, startTransition] = useTransition();
  const [activeOperation, setActiveOperation] = useState<"reset" | "resend" | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const resendAvailableAt = useRef(0);
  const busy = useRef(false);
  const queryClient = useQueryClient();
  const router = useRouter();
  const {
    register,
    handleSubmit,
    reset,
    resetField,
    formState: { errors },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetPasswordSchema),
    mode: "onTouched",
    defaultValues: { otp: "", password: "", confirmPassword: "" },
  });

  useEffect(() => {
    if (!readRecoveryEmail()) {
      router.replace("/forgot-password");
      return;
    }

    function clearRestoredForm(event: PageTransitionEvent) {
      if (!event.persisted) return;
      if (!readRecoveryEmail()) {
        router.replace("/forgot-password");
        return;
      }
      reset();
      setError("");
      setResendError("");
    }

    window.addEventListener("pageshow", clearRestoredForm);
    return () => window.removeEventListener("pageshow", clearRestoredForm);
  }, [reset, router]);

  useEffect(() => {
    if (!remainingSeconds) return;
    const interval = window.setInterval(() => {
      setRemainingSeconds(
        Math.max(0, Math.ceil((resendAvailableAt.current - Date.now()) / 1000)),
      );
    }, 250);
    return () => window.clearInterval(interval);
  }, [remainingSeconds]);

  // Elapsed time keeps the cooldown accurate when a tab is in the background.
  function resendCode() {
    if (busy.current || !email || Date.now() < resendAvailableAt.current) return;
    busy.current = true;
    setActiveOperation("resend");
    setResendError("");
    setError("");

    startTransition(async () => {
      try {
        const result = await requestPasswordReset({
          email,
          type: "forget-password",
        });
        if (result.error) {
          setResendError(authErrorMessage(result.error));
          return;
        }

        resetField("otp");
        resendAvailableAt.current = Date.now() + resendDelayMs;
        setRemainingSeconds(Math.ceil(resendDelayMs / 1000));
        toast.success("If this address needs a reset, a new code is on its way.");
      } catch (cause) {
        setResendError(
          authErrorMessage(cause, "We couldn't send another code. Please try again."),
        );
      } finally {
        busy.current = false;
        setActiveOperation(null);
      }
    });
  }

  // Clear the recovery address and credentials only after the provider accepts the reset.
  function submit(values: ResetValues) {
    if (busy.current || !email) return;
    busy.current = true;
    setActiveOperation("reset");
    setError("");
    setResendError("");

    startTransition(async () => {
      try {
        const result = await resetPassword({
          email,
          otp: values.otp,
          password: values.password,
        });
        if (result.error) {
          setError(
            authErrorMessage(
              result.error,
              "We couldn't reset your password. The code may be invalid, expired or already used. Request a new code.",
            ),
          );
          return;
        }

        reset();
        sessionStorage.removeItem(resetEmailKey);
        queryClient.clear();
        toast.success("Password reset. Sign in with your new password.");
        router.replace("/sign-in");
      } catch (cause) {
        setError(
          authErrorMessage(
            cause,
            "Password reset wasn't confirmed. The code may be invalid, expired or already used. Try again or request a new code.",
          ),
        );
      } finally {
        busy.current = false;
        setActiveOperation(null);
      }
    });
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    void handleSubmit(submit)(event);
  }

  return {
    email,
    register,
    errors,
    error,
    resendError,
    pending: activeOperation === "reset",
    resending: activeOperation === "resend",
    busy: transitionPending || activeOperation !== null,
    remainingSeconds,
    resendCode,
    onSubmit,
  };
}
