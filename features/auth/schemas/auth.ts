import { z } from "zod";

/** Email whitespace is normalized; passwords are never trimmed or transformed. */
export const emailSchema = z
  .string()
  .trim()
  .pipe(z.email("Enter a valid email address."));

/** Mirror the provider's password limits for form feedback; managed auth stays authoritative. */
export const newPasswordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(128, "Use no more than 128 characters.");

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(8, "Use at least 8 characters."),
});

export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name."),
  email: emailSchema,
  password: newPasswordSchema,
});

/** Confirmation is checked in the form and is never sent to the managed provider. */
export const signUpFormSchema = signUpSchema
  .extend({ confirmPassword: z.string().min(1, "Confirm your password.") })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const emailFormSchema = z.object({ email: emailSchema });
export const verificationSchema = z.object({
  email: emailSchema,
  otp: z.string().trim().min(1, "Enter the code from your email."),
});
export const otpFormSchema = verificationSchema.pick({ otp: true });

export const resetPasswordSchema = z
  .object({
    otp: z.string().trim().min(1, "Enter the reset code from your email."),
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Your passwords don't match.",
  });
