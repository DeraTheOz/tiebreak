// Exercise the installed SDK with synthetic data and fully intercepted network transport.
import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createNeonAuth } from "@neon/auth/next/server";

const fixtures = vi.hoisted(() => ({ cookies: "", set: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: fixtures.set }),
  headers: async () => new Headers({ cookie: fixtures.cookies, origin: "https://app.example.test" }),
}));
const auth = createNeonAuth({ baseUrl: "https://provider.example.test/auth", cookies: { secret: "synthetic-test-secret-with-32-characters" }, logLevel: "silent" });
const data = { user: { id: "creator-a", name: "Alex", email: "alex@example.test", emailVerified: true, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" }, session: { id: "session-a", userId: "creator-a", token: "synthetic", expiresAt: "2030-01-01T00:00:00.000Z", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" } };
afterEach(() => { vi.unstubAllGlobals(); fixtures.cookies = ""; });
it("the installed SDK forwards fresh session reads and returns its canonical subject", async () => {
  fixtures.cookies = "__Secure-neon-auth.session_token=synthetic";
  const fetch = vi.fn().mockResolvedValue(Response.json(data)); vi.stubGlobal("fetch", fetch);
  const result = await auth.getSession({ query: { disableCookieCache: "true" } });
  expect(result.data?.user.id).toBe("creator-a");
  expect(fetch.mock.calls[0][0]).toBe("https://provider.example.test/auth/get-session?disableCookieCache=true");
  expect(new Headers(fetch.mock.calls[0][1].headers).get("cookie")).toContain("session_token=synthetic");
});
it("the installed SDK completes its callback exchange and removes the verifier", async () => {
  const fetch = vi.fn().mockImplementation(async () => Response.json(data, { headers: { "Set-Cookie": "__Secure-neon-auth.session_token=synthetic; Path=/; HttpOnly; Secure; SameSite=Lax" } }));
  vi.stubGlobal("fetch", fetch);
  const request = new NextRequest("https://app.example.test/auth/callback?neon_auth_session_verifier=synthetic-verifier", { headers: { cookie: "__Secure-neon-auth.session_challenge=synthetic-challenge" } });
  const response = await auth.middleware({ publicRoutes: ["/auth/callback"], loginUrl: "/sign-in" })(request);
  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe("https://app.example.test/auth/callback");
  const cookies = response.headers.getSetCookie().join(";");
  expect(cookies).toContain("session_token=synthetic"); expect(cookies.toLowerCase()).toContain("httponly"); expect(cookies.toLowerCase()).toContain("secure");
});
it("the installed SDK calls the managed reset-code endpoint with the expected payload", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ status: true })); vi.stubGlobal("fetch", fetch);
  const { requestPasswordReset } = await import("@/features/auth/mutations/auth.mutations");
  const result = await requestPasswordReset({ email: "alex@example.test", type: "forget-password" });
  expect(result.error).toBeNull(); expect(String(fetch.mock.calls[0][0])).toContain("/email-otp/send-verification-otp");
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ email: "alex@example.test", type: "forget-password" });
});
it("the browser SDK sign-out request is compatible with the app transport", async () => {
  const { signOutSession } = await import("@/features/auth/mutations/auth.mutations");
  const fetch = vi.fn().mockResolvedValue(Response.json({ success: true })); vi.stubGlobal("fetch", fetch);
  await signOutSession();
  expect(fetch.mock.calls[0][1].method).toBe("POST");
  expect(new Headers(fetch.mock.calls[0][1].headers).get("content-type")).toBe("application/json");
});
it("browser SDK form payloads satisfy the server allowlist", async () => {
  const operations = await import("@/features/auth/mutations/auth.mutations");
  const { authRequestSchema } = await import("@/lib/auth/request-policy");
  const origin = "https://app.example.test";
  const fetch = vi.fn().mockImplementation(async () => Response.json({ code: "FIXTURE_STOP" }, { status: 400 }));
  vi.stubGlobal("fetch", fetch);
  const cases = [
    { path: "sign-up/email", run: () => operations.signUpWithEmail({ name: "Alex", email: "a@example.test", password: "fixture-password" }) },
    { path: "sign-in/email", run: () => operations.signInWithEmail({ email: "a@example.test", password: "fixture-password" }) },
    { path: "email-otp/send-verification-otp", run: () => operations.sendVerificationCode({ email: "a@example.test", type: "email-verification" }) },
    { path: "email-otp/verify-email", run: () => operations.verifyEmail({ email: "a@example.test", otp: "123456" }) },
    { path: "email-otp/send-verification-otp", run: () => operations.requestPasswordReset({ email: "a@example.test", type: "forget-password" }) },
    { path: "email-otp/reset-password", run: () => operations.resetPassword({ email: "a@example.test", otp: "123456", password: "fixture-password" }) },
    { path: "sign-in/social", run: () => operations.signInWithGoogle({ provider: "google", callbackURL: `${origin}/auth/callback`, newUserCallbackURL: `${origin}/auth/callback`, errorCallbackURL: `${origin}/sign-in?error=oauth` }) },
  ];
  for (const item of cases) {
    fetch.mockClear(); await expect(item.run()).rejects.toBeDefined();
    expect(String(fetch.mock.calls[0][0])).toContain(item.path);
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(authRequestSchema(item.path, origin)!.safeParse(body).success, item.path).toBe(true);
  }
});
