import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), hasCookie: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", () => ({
  getAuth: () => ({ getSession: mocks.getSession }),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ has: mocks.hasCookie }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));
import {
  getCreatorSession,
  redirectAuthenticated,
  requireVerifiedCreator,
} from "@/lib/auth/session";

/** Synthetic session fixture, never a real managed identity. */
function session(
  verified: boolean,
  id = "creator-a",
  expiresAt = new Date(Date.now() + 60000).toISOString(),
) {
  return {
    session: { expiresAt },
    user: { id, name: "Alex", emailVerified: verified },
  };
}
beforeEach(() => {
  mocks.hasCookie.mockReturnValue(true);
  mocks.getSession.mockResolvedValue({ data: null, error: null });
});

describe("server-side creator boundary with mocked SDK", () => {
  it("denies missing cookies without provider calls", async () => {
    mocks.hasCookie.mockReturnValue(false);
    await expect(requireVerifiedCreator()).rejects.toThrow(
      "REDIRECT:/sign-in?returnTo=%2Fdashboard",
    );
    expect(mocks.getSession).not.toHaveBeenCalled();
  });
  it("does not trust cookie presence", async () => {
    await expect(requireVerifiedCreator()).rejects.toThrow("REDIRECT:/sign-in");
  });
  it("denies unverified sessions", async () => {
    mocks.getSession.mockResolvedValue({ data: session(false), error: null });
    await expect(requireVerifiedCreator()).rejects.toThrow(
      "REDIRECT:/verify-email",
    );
  });
  it.each(["creator-a", "creator-b"])(
    "returns only the canonical subject for %s",
    async (id) => {
      mocks.getSession.mockResolvedValue({
        data: session(true, id),
        error: null,
      });
      expect(await requireVerifiedCreator()).toEqual({ id, name: "Alex" });
      expect(mocks.getSession).toHaveBeenCalledWith({
        query: { disableCookieCache: "true" },
      });
    },
  );
  it.each(["2000-01-01T00:00:00.000Z", "not-a-date"])(
    "rejects expired/malformed expiry %s",
    async (expiry) => {
      mocks.getSession.mockResolvedValue({
        data: session(true, "creator", expiry),
        error: null,
      });
      expect(await getCreatorSession()).toBeNull();
    },
  );
  it("fails closed during provider failures, without pretending signed out", async () => {
    mocks.getSession.mockResolvedValue({
      data: null,
      error: { message: "private provider detail" },
    });
    await expect(requireVerifiedCreator()).rejects.toThrow(
      "We couldn't check your session",
    );
  });
  it("redirects verified users away from auth screens to a safe destination", async () => {
    mocks.getSession.mockResolvedValue({ data: session(true), error: null });
    await expect(redirectAuthenticated("https://evil.test")).rejects.toThrow(
      "REDIRECT:/dashboard",
    );
  });
});
