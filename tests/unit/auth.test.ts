// Authentication schema and redirect regressions; no provider or environment access.
import { describe, expect, it } from "vitest";
import { emailFormSchema, newPasswordSchema, resetPasswordSchema, signInSchema, signUpSchema, verificationSchema } from "@/features/auth/schemas/auth";
import { safeReturnTo } from "@/features/auth/utils/redirect";
import { authErrorMessage } from "@/features/auth/utils/errors";
import { authRequestSchema } from "@/lib/auth/request-policy";

describe("auth form validation", () => {
  it("requires name, valid email and the provider's default new-password length", () => {
    expect(signUpSchema.safeParse({ name: " ", email: "no", password: "short" }).success).toBe(false);
    expect(signUpSchema.parse({ name: " Alex ", email: " alex@example.test ", password: "  secret  " })).toEqual({ name: "Alex", email: "alex@example.test", password: "  secret  " });
  });
  it("preserves password whitespace and requires eight characters on sign-in", () => {
    expect(signInSchema.parse({ email: "alex@example.test", password: "  secret  " }).password).toBe("  secret  ");
    expect(signInSchema.safeParse({ email: "alex@example.test", password: "short" }).success).toBe(false);
    expect(signInSchema.safeParse({ email: "alex@example.test", password: "" }).success).toBe(false);
  });
  it("enforces boundaries and confirmation for new passwords", () => {
    expect(newPasswordSchema.safeParse("a".repeat(7)).success).toBe(false);
    expect(newPasswordSchema.safeParse("a".repeat(8)).success).toBe(true);
    expect(newPasswordSchema.safeParse("a".repeat(128)).success).toBe(true);
    expect(newPasswordSchema.safeParse("a".repeat(129)).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ password: "long enough", confirmPassword: "different" }).success).toBe(false);
  });
  it("validates recovery and verification without inventing an OTP length", () => {
    expect(emailFormSchema.safeParse({ email: "invalid" }).success).toBe(false);
    expect(verificationSchema.safeParse({ email: "alex@example.test", otp: "" }).success).toBe(false);
    expect(verificationSchema.safeParse({ email: "alex@example.test", otp: "123456" }).success).toBe(true);
  });
});

describe("safe return destinations", () => {
  it.each(["https://evil.test", "//evil.test", "/\\evil.test", "/dashboard/../sign-in", "/dashboard/%2f%2fevil.test", "/dashboard?returnTo=https://evil.test", "/dashboard#x", "/dashboard\n", "/dashboard-evil", "javascript:alert(1)", ["/dashboard"], null])("rejects unsafe or ambiguous input %j", (value) => {
    expect(safeReturnTo(value)).toBe("/dashboard");
  });
  it("accepts workspace paths", () => expect(safeReturnTo("/dashboard/polls/abc-123")).toBe("/dashboard/polls/abc-123"));
});

it("maps only reviewed error codes, never raw messages", () => {
  expect(authErrorMessage({ code: "SQL_SECRET" })).not.toContain("SQL_SECRET");
  expect(authErrorMessage({ status: 429 })).toContain("wait");
});

it("rejects unapproved providers, callback origins, redirect targets and client identity fields", () => {
  const schema = authRequestSchema("sign-in/social", "http://localhost:3000")!;
  const valid = { provider: "google", callbackURL: "http://localhost:3000/auth/callback", newUserCallbackURL: "http://localhost:3000/auth/callback", errorCallbackURL: "http://localhost:3000/sign-in?error=oauth" };
  expect(schema.safeParse(valid).success).toBe(true);
  expect(schema.safeParse({ ...valid, provider: "github" }).success).toBe(false);
  expect(schema.safeParse({ ...valid, callbackURL: "https://evil.test/auth/callback" }).success).toBe(false);
  expect(schema.safeParse({ ...valid, callbackURL: "http://localhost:3000/auth/callback?returnTo=//evil.test" }).success).toBe(false);
  expect(authRequestSchema("sign-up/email", "http://localhost:3000")!.safeParse({ name: "Alex", email: "a@example.test", password: "long enough", emailVerified: true }).success).toBe(false);
});
it("handles Neon's thrown HTTP error shape without exposing its message", () => {
  expect(authErrorMessage({ message: "private", code: "unknown_error", error: { status: 429, code: "AUTH_FAILED", message: "private" } })).toContain("wait");
  expect(authErrorMessage({ error: { status: 403, code: "EMAIL_NOT_VERIFIED" } })).toContain("Verify your email");
  expect(authErrorMessage(new Error("private token"))).not.toContain("private token");
});
