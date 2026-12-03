// Real React refs and QueryClient; forms, provider calls and browser APIs are mocked.
// SSR captures callbacks only. Reactive rendering and pending UI need browser tests.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useCredentialForm } from "@/features/auth/hooks/use-credential-form";
import { useEmailVerification } from "@/features/auth/hooks/use-email-verification";
import { useForgotPassword } from "@/features/auth/hooks/use-forgot-password";
import { useSignOut } from "@/features/auth/hooks/use-sign-out";
import * as operations from "@/features/auth/mutations/auth.mutations";

const fixture = vi.hoisted(() => ({
  values: {} as Record<string, string>, reset: vi.fn(), resetField: vi.fn(), fieldError: vi.fn(),
  replace: vi.fn(), push: vi.fn(), replaceRoute: vi.fn(), transition: Promise.resolve(),
}));
let client: QueryClient;
vi.mock("react", async (original) => ({
  ...await original<typeof import("react")>(),
  useTransition: () => [false, (action: () => Promise<void>) => {
    fixture.transition = Promise.resolve().then(action);
  }],
}));
vi.mock("@tanstack/react-query", async (original) => ({
  ...await original<typeof import("@tanstack/react-query")>(), useQueryClient: () => client,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: fixture.push, replace: fixture.replaceRoute }) }));
vi.mock("react-hook-form", () => ({ useForm: () => ({
  register: vi.fn(), formState: { errors: {} }, reset: fixture.reset, resetField: fixture.resetField,
  getValues: () => fixture.values, setError: fixture.fieldError,
  handleSubmit: (callback: (values: Record<string, string>) => void) => () => callback(fixture.values),
}) }));
vi.mock("@/features/auth/mutations/auth.mutations", () => ({
  signInWithEmail: vi.fn(), signUpWithEmail: vi.fn(), signInWithGoogle: vi.fn(),
  sendVerificationCode: vi.fn(), verifyEmail: vi.fn(), requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(), signOutSession: vi.fn(),
}));

/** Capture event callbacks from a valid React render without emulating React state updates. */
function capture<T>(useWorkflow: () => T): T {
  let result!: T;
  function Probe() { result = useWorkflow(); return null; }
  renderToStaticMarkup(createElement(Probe));
  return result;
}
/** Invoke the mocked form adapter, which supplies synthetic values rather than DOM fields. */
async function submit(workflow: { onSubmit: (event: React.SubmitEvent<HTMLFormElement>) => void }) {
  const previous = fixture.transition;
  workflow.onSubmit({} as React.SubmitEvent<HTMLFormElement>);
  if (fixture.transition !== previous) await fixture.transition;
}
/** Await the transition started by a non-form control. */
async function invoke(action: () => void) {
  action();
  await fixture.transition;
}
beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient(); client.setQueryData(["private"], "previous identity");
  fixture.values = { name: "Alex", email: "a@example.test", password: " exact password ", otp: "123456", confirmPassword: " exact password " };
  vi.stubGlobal("window", { location: { origin: "https://app.example.test", replace: fixture.replace } });
  vi.stubGlobal("sessionStorage", { setItem: vi.fn(), removeItem: vi.fn(), getItem: vi.fn() });
});
afterEach(() => { client.clear(); vi.unstubAllGlobals(); });

it("sign-in preserves exact credentials, clears prior identity and uses a safe guarded destination", async () => {
  vi.mocked(operations.signInWithEmail).mockResolvedValue({ error: null } as never);
  const workflow = capture(() => useCredentialForm({ mode: "sign-in", returnTo: "//evil.test" }));
  await submit(workflow);
  expect(operations.signInWithEmail).toHaveBeenCalledWith({ email: fixture.values.email, password: fixture.values.password });
  expect(fixture.resetField).toHaveBeenCalledWith("password");
  expect(client.getQueryData(["private"])).toBeUndefined();
  expect(client.getMutationCache().getAll()).toHaveLength(0);
  expect(fixture.replace).toHaveBeenCalledWith("/auth/callback?returnTo=%2Fdashboard");
});
it("registration keeps the new email for the code step without sending another code", async () => {
  vi.mocked(operations.signUpWithEmail).mockResolvedValue({ error: null } as never);
  await submit(capture(() => useCredentialForm({ mode: "sign-up", returnTo: "/dashboard" })));
  expect(operations.signUpWithEmail).toHaveBeenCalledWith({ name: "Alex", email: "a@example.test", password: " exact password " });
  expect(fixture.replace).not.toHaveBeenCalled();
  expect(operations.sendVerificationCode).not.toHaveBeenCalled();
});
it.each([false, true])("failed credentials retain cache and release the lock (thrown=%s)", async (thrown) => {
  const operation = vi.mocked(operations.signInWithEmail);
  if (thrown) operation.mockRejectedValueOnce(new Error("private"));
  else operation.mockResolvedValueOnce({ error: { code: "AUTH_FAILED" } } as never);
  const workflow = capture(() => useCredentialForm({ mode: "sign-in", returnTo: "/dashboard" }));
  await submit(workflow);
  expect(client.getQueryData(["private"])).toBe("previous identity");
  expect(fixture.replace).not.toHaveBeenCalled();
  expect(fixture.resetField).not.toHaveBeenCalled();
  operation.mockResolvedValueOnce({ error: null } as never);
  await submit(workflow);
  expect(fixture.replace).toHaveBeenCalledOnce();
});
it("email and Google share one synchronous lock", async () => {
  let release!: (value: never) => void;
  vi.mocked(operations.signInWithEmail).mockReturnValue(new Promise((resolve) => { release = resolve; }));
  const workflow = capture(() => useCredentialForm({ mode: "sign-in", returnTo: "/dashboard" }));
  const first = submit(workflow);
  await submit(workflow); workflow.google();
  expect(operations.signInWithEmail).toHaveBeenCalledOnce();
  expect(operations.signInWithGoogle).not.toHaveBeenCalled();
  release({ error: null } as never); await first;
});
it("Google callbacks use the same origin and a sanitized destination", async () => {
  vi.mocked(operations.signInWithGoogle).mockResolvedValue({ error: null } as never);
  await invoke(capture(() => useCredentialForm({ mode: "sign-in", returnTo: "https://evil.test" })).google);
  expect(operations.signInWithGoogle).toHaveBeenCalledWith({ provider: "google", callbackURL: "https://app.example.test/auth/callback?returnTo=%2Fdashboard", newUserCallbackURL: "https://app.example.test/auth/callback", errorCallbackURL: "https://app.example.test/sign-in?error=oauth" });
  expect(client.getQueryData(["private"])).toBeUndefined();
});
it("verification pairs the code with the known email and clears cache only after acceptance", async () => {
  const workflow = capture(() => useEmailVerification({ returnTo: "/dashboard", initialEmail: "a@example.test" }));
  expect(operations.sendVerificationCode).not.toHaveBeenCalled();
  fixture.values.email = "wrong@example.test";
  vi.mocked(operations.sendVerificationCode).mockResolvedValue({ error: null } as never);
  await invoke(workflow.sendCode);
  expect(operations.sendVerificationCode).toHaveBeenCalledWith({ email: "a@example.test", type: "email-verification" });
  vi.mocked(operations.verifyEmail).mockResolvedValueOnce({ error: { code: "AUTH_FAILED" } } as never);
  await submit(workflow);
  expect(operations.verifyEmail).toHaveBeenCalledWith({ email: "a@example.test", otp: "123456" });
  expect(fixture.replace).not.toHaveBeenCalled();
  expect(client.getQueryData(["private"])).toBe("previous identity");
  vi.mocked(operations.verifyEmail).mockResolvedValueOnce({ error: null } as never);
  await submit(workflow);
  expect(client.getQueryData(["private"])).toBeUndefined();
  expect(fixture.replace).toHaveBeenCalledWith("/auth/callback?returnTo=%2Fdashboard");
});
it("recovery requests an email reset code without changing identity", async () => {
  vi.mocked(operations.requestPasswordReset).mockResolvedValue({ error: null } as never);
  await submit(capture(useForgotPassword));
  expect(operations.requestPasswordReset).toHaveBeenCalledWith({ email: "a@example.test", type: "forget-password" });
  expect(client.getQueryData(["private"])).toBe("previous identity");
  expect(fixture.replace).not.toHaveBeenCalled();
  expect(sessionStorage.setItem).toHaveBeenCalledWith("tiebreak:password-reset-email", "a@example.test");
  expect(fixture.reset).toHaveBeenCalledOnce();
  expect(fixture.push).toHaveBeenCalledWith("/reset-password");
});
it("sign-out preserves identity on failure and clears it on confirmed retry", async () => {
  const workflow = capture(useSignOut);
  vi.mocked(operations.signOutSession).mockResolvedValueOnce({ error: { code: "AUTH_FAILED" } } as never);
  await invoke(workflow.signOut); expect(fixture.replace).not.toHaveBeenCalled();
  expect(client.getQueryData(["private"])).toBe("previous identity");
  vi.mocked(operations.signOutSession).mockResolvedValueOnce({ error: null } as never);
  await invoke(workflow.signOut); expect(client.getQueryData(["private"])).toBeUndefined();
  expect(fixture.replace).toHaveBeenCalledWith("/sign-in");
});
