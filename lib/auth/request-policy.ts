import { z } from "zod";
import {
  emailFormSchema,
  newPasswordSchema,
  signInSchema,
  signUpSchema,
  verificationSchema,
} from "@/features/auth/schemas/auth";
import { safeReturnTo } from "@/features/auth/utils/redirect";

/**
 * Accept only same-origin callback URLs with the expected path and query shape.
 * @param origin - The trusted app origin the provider must return to.
 * @param path - The one callback path allowed for this provider field.
 */
function callbackSchema(origin: string, path: string) {
  return z.string().refine((value) => {
    try {
      const url = new URL(value);
      if (
        url.origin !== origin ||
        url.pathname !== path ||
        url.hash ||
        url.username ||
        url.password
      )
        return false;

      if (path === "/auth/callback")
        return (
          [...url.searchParams.keys()].every((key) => key === "returnTo") &&
          (!url.searchParams.has("returnTo") ||
            safeReturnTo(url.searchParams.get("returnTo")) ===
              url.searchParams.get("returnTo"))
        );

      return path === "/sign-in" ? url.search === "?error=oauth" : !url.search;
    } catch {
      return false;
    }
  });
}

/**
 * Select the server-side payload schema for an exposed auth endpoint.
 * @param path - The catch-all path relative to the auth route.
 * @param origin - The trusted app origin used to validate callback URLs.
 * @returns A strict schema, or null when this app does not expose the endpoint.
 */
export function authRequestSchema(path: string, origin: string) {
  switch (path) {
    case "sign-up/email":
      return signUpSchema.strict();
    case "sign-in/email":
      return signInSchema.strict();
    case "email-otp/send-verification-otp":
      return emailFormSchema
        .extend({ type: z.enum(["email-verification", "forget-password"]) })
        .strict();
    case "email-otp/verify-email":
      return verificationSchema.strict();
    case "email-otp/reset-password":
      return z
        .object({
          email: emailFormSchema.shape.email,
          otp: z.string().trim().min(1),
          password: newPasswordSchema,
        })
        .strict();
    case "sign-in/social":
      return z
        .object({
          provider: z.literal("google"),
          callbackURL: callbackSchema(origin, "/auth/callback"),
          newUserCallbackURL: callbackSchema(origin, "/auth/callback"),
          errorCallbackURL: callbackSchema(origin, "/sign-in"),
        })
        .strict();
    case "sign-out":
      return z.object({}).strict();
    default:
      return null;
  }
}
