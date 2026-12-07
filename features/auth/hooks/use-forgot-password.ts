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
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { emailFormSchema } from "../schemas/auth";
import { authErrorMessage } from "../utils/errors";
import { requestPasswordReset } from "../mutations/auth.mutations";
import { resetEmailKey } from "../utils/reset-email";

/**
 * Request a reset code without treating a successful provider response as proof
 * that the address belongs to an account. Keep the address in this tab for reset.
 */
export function useForgotPassword() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(emailFormSchema),
    defaultValues: { email: "" },
  });

  useEffect(() => {
    function clearRestoredForm(event: PageTransitionEvent) {
      if (!event.persisted) return;
      reset();
      setError("");
    }

    window.addEventListener("pageshow", clearRestoredForm);
    return () => window.removeEventListener("pageshow", clearRestoredForm);
  }, [reset]);

  // A successful request does not confirm an account exists.
  function submit(values: { email: string }) {
    if (busy.current) return;
    busy.current = true;
    setError("");

    startTransition(async () => {
      try {
        const result = await requestPasswordReset({
          email: values.email,
          type: "forget-password",
        });

        if (result.error) {
          setError(authErrorMessage(result.error));
          return;
        }

        sessionStorage.setItem(resetEmailKey, values.email);
        reset();
        setError("");
        toast.success("If this address has an account, a reset code is on its way.");
        router.push("/reset-password");
      } catch (error) {
        setError(
          authErrorMessage(
            error,
            "We couldn't confirm the reset request. Please try again.",
          ),
        );
      } finally {
        busy.current = false;
      }
    });
  }

  // Keep RHF's ref-backed submission setup inside the event handler.
  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    void handleSubmit(submit)(event);
  }

  return { register, errors, error, pending, onSubmit };
}
