import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), management: vi.fn(), mine: vi.fn(), submit: vi.fn(), moderate: vi.fn(), rate: vi.fn(), moderationRate: vi.fn(), policy: vi.fn(), cookie: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getCreatorSession: mocks.session }));
vi.mock("@/features/polls/services/poll-management.service", () => ({ getPollManagement: mocks.management }));
vi.mock("@/features/suggestions/services/suggestions.service", () => ({
  getMySuggestions: mocks.mine,
  submitSuggestion: mocks.submit,
  moderateSuggestion: mocks.moderate,
  SuggestionError: class extends Error { constructor(public code: string, public status: number) { super(code); } },
}));
vi.mock("@/lib/http/public-route", () => ({ publicRateResponse: mocks.rate, publicWritePolicy: mocks.policy }));
vi.mock("@/lib/http/moderation-rate-limit", () => ({ checkModerationRateLimit: mocks.moderationRate }));
vi.mock("next/headers", () => ({ cookies: mocks.cookie }));

import { GET as getManagement } from "@/app/api/v1/polls/[pollId]/route";
import { GET as getMine } from "@/app/api/v1/public/polls/[slug]/rounds/[roundId]/suggestions/mine/route";
import { POST as postSuggestion } from "@/app/api/v1/public/polls/[slug]/rounds/[roundId]/suggestions/route";
import { POST as approveSuggestion } from "@/app/api/v1/polls/[pollId]/rounds/[roundId]/suggestions/[suggestionId]/approve/route";

describe("M06 response boundaries", () => {
  const pollId = crypto.randomUUID();
  const roundId = "r".repeat(24);
  const slug = "s".repeat(24);

  beforeEach(() => {
    mocks.session.mockReset(); mocks.management.mockReset(); mocks.mine.mockReset(); mocks.submit.mockReset(); mocks.moderate.mockReset(); mocks.rate.mockReset(); mocks.moderationRate.mockReset(); mocks.policy.mockReset(); mocks.cookie.mockReset();
    mocks.rate.mockResolvedValue(null);
    mocks.policy.mockReturnValue(null);
    mocks.moderationRate.mockResolvedValue({ allowed: true, retryAfterSeconds: 1 });
    mocks.cookie.mockResolvedValue({ get: () => ({ value: "fixture-guest-cookie" }) });
  });

  it("requires a verified creator and masks non-owned management resources", async () => {
    const context = { params: Promise.resolve({ pollId }) };
    const request = new Request(`https://tiebreak.example/api/v1/polls/${pollId}`);
    mocks.session.mockResolvedValueOnce(null);
    expect((await getManagement(request, context)).status).toBe(401);
    mocks.session.mockResolvedValueOnce({ user: { id: crypto.randomUUID(), emailVerified: false } });
    expect((await getManagement(request, context)).status).toBe(403);
    mocks.session.mockResolvedValue({ user: { id: crypto.randomUUID(), emailVerified: true } });
    mocks.management.mockResolvedValue(null);
    const missing = await getManagement(request, context);
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe("NOT_FOUND");
  });

  it("does not add guest credentials to owner management payloads", async () => {
    mocks.session.mockResolvedValue({ user: { id: crypto.randomUUID(), emailVerified: true } });
    mocks.management.mockResolvedValue({ pollId, slug, results: { ballotCount: 1 }, suggestions: { pending: 0 } });
    const response = await getManagement(new Request(`https://tiebreak.example/api/v1/polls/${pollId}`), { params: Promise.resolve({ pollId }) });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.text()).not.toContain("credential");
  });

  it("requires a guest cookie for personal status and keeps that response private", async () => {
    const context = { params: Promise.resolve({ slug, roundId }) };
    const request = new Request(`https://tiebreak.example/api/v1/public/polls/${slug}/rounds/${roundId}/suggestions/mine`);
    mocks.cookie.mockResolvedValueOnce({ get: () => undefined });
    expect((await getMine(request, context)).status).toBe(401);
    mocks.mine.mockResolvedValue({ roundId, roundClosed: false, items: [{ id: "own", status: "pending" }] });
    const response = await getMine(request, context);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect((await response.json()).data.items).toEqual([{ id: "own", status: "pending" }]);
    expect(mocks.mine).toHaveBeenCalledWith(slug, roundId, "fixture-guest-cookie");
  });

  it("scopes suggestion writes to the guest cookie and honors the distributed limit", async () => {
    const context = { params: Promise.resolve({ slug, roundId }) };
    const request = () => new Request(`https://tiebreak.example/api/v1/public/polls/${slug}/rounds/${roundId}/suggestions`, {
      method: "POST", headers: { Origin: "https://tiebreak.example", "Content-Type": "application/json" }, body: JSON.stringify({ label: "Green" }),
    });
    mocks.cookie.mockResolvedValueOnce({ get: () => undefined });
    expect((await postSuggestion(request(), context)).status).toBe(401);
    mocks.rate.mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "21" } }));
    const limited = await postSuggestion(request(), context);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("21");
    expect(mocks.submit).not.toHaveBeenCalled();
    mocks.submit.mockResolvedValue({ id: "proposal", label: "Green", status: "pending" });
    const submitted = await postSuggestion(request(), context);
    expect(submitted.status).toBe(201);
    expect(submitted.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mocks.submit).toHaveBeenCalledWith(slug, roundId, "fixture-guest-cookie", { label: "Green" });
    expect(mocks.rate).toHaveBeenCalledWith("suggestionGuest", expect.stringMatching(new RegExp(`^${slug}:`)), expect.any(String));
  });

  it("requires verified owner context and a moderation budget before approval", async () => {
    const suggestionId = "x".repeat(24);
    const context = { params: Promise.resolve({ pollId, roundId, suggestionId }) };
    const request = () => new Request(`https://tiebreak.example/api/v1/polls/${pollId}/rounds/${roundId}/suggestions/${suggestionId}/approve`, {
      method: "POST", headers: { Origin: "https://tiebreak.example", "Content-Type": "application/json" }, body: JSON.stringify({ acknowledgeFairness: true }),
    });
    mocks.session.mockResolvedValueOnce(null);
    expect((await approveSuggestion(request(), context)).status).toBe(401);
    mocks.session.mockResolvedValueOnce({ user: { id: crypto.randomUUID(), emailVerified: false } });
    expect((await approveSuggestion(request(), context)).status).toBe(403);
    const ownerId = crypto.randomUUID();
    mocks.session.mockResolvedValue({ user: { id: ownerId, emailVerified: true } });
    mocks.moderationRate.mockResolvedValueOnce({ allowed: false, retryAfterSeconds: 18 });
    const limited = await approveSuggestion(request(), context);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("18");
    mocks.moderate.mockResolvedValue({ suggestion: { id: suggestionId, status: "approved" } });
    const approved = await approveSuggestion(request(), context);
    expect(approved.status).toBe(200);
    expect(mocks.moderate).toHaveBeenCalledWith(ownerId, pollId, roundId, suggestionId, "approve", { acknowledgeFairness: true });
  });
});
