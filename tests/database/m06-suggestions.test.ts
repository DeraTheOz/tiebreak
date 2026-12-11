import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { eq } from "drizzle-orm";
import { IPv4WebSocket } from "@/tests/helpers/ipv4-websocket";
import * as schema from "@/lib/db/schema";
import { publishPoll } from "@/features/polls/services/publication.service";
import { initializeGuest, getCurrentPublicPoll, submitPublicBallot } from "@/features/voting/services/public-voting.service";
import { newGuestCredential } from "@/features/participants/utils/guest-credential";
import { getModerationQueue, getMySuggestions, moderateSuggestion, submitSuggestion } from "@/features/suggestions/services/suggestions.service";
import { getPollManagement } from "@/features/polls/services/poll-management.service";

const testUrl = process.env.TEST_DATABASE_URL;
const isolated = process.env.TIEBREAK_ISOLATED_DB === "YES" && !!testUrl && testUrl !== process.env.DATABASE_URL;
const describeDatabase = isolated ? describe : describe.skip;
neonConfig.webSocketConstructor = IPv4WebSocket;

describeDatabase("M06 real PostgreSQL suggestions", () => {
  const creatorId = crypto.randomUUID();
  const otherCreator = crypto.randomUUID();
  const priorSecret = process.env.GUEST_CREDENTIAL_SECRET;
  let pool: Pool;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let pollId: string | undefined;
  let capacityPollId: string | undefined;
  let slug: string;
  let roundId: string;
  let guestA: string;
  let guestB: string;

  beforeAll(async () => {
    pool = new Pool({ connectionString: testUrl, max: 4 });
    db = drizzle({ client: pool, schema });
    process.env.GUEST_CREDENTIAL_SECRET = "test-only-guest-secret-with-at-least-32-characters";
    const published = await publishPoll(creatorId, {
      question: "M06 isolated suggestion fixture", description: null,
      options: [{ label: "Red" }, { label: "Blue" }],
      config: { votingMode: "single", maxSelections: 1, identityMode: "anonymous", resultsVisibility: "after_close", allowVoteChanges: false, allowSuggestions: true },
      deadline: { kind: "duration", seconds: 3600 },
    }, crypto.randomUUID(), db);
    pollId = published.pollId; slug = published.slug; roundId = published.roundId;
    guestA = newGuestCredential(process.env.GUEST_CREDENTIAL_SECRET!);
    guestB = newGuestCredential(process.env.GUEST_CREDENTIAL_SECRET!);
    await initializeGuest(slug, guestA, db);
    await initializeGuest(slug, guestB, db);
  });

  afterAll(async () => {
    for (const id of [pollId, capacityPollId].filter((value): value is string => !!value)) {
      const rounds = await db.select({ id: schema.pollRounds.id }).from(schema.pollRounds).where(eq(schema.pollRounds.pollId, id));
      for (const round of rounds) {
        await db.delete(schema.ballotSelections).where(eq(schema.ballotSelections.roundId, round.id));
        await db.delete(schema.ballots).where(eq(schema.ballots.roundId, round.id));
        await db.delete(schema.suggestions).where(eq(schema.suggestions.roundId, round.id));
        await db.delete(schema.roundParticipants).where(eq(schema.roundParticipants.roundId, round.id));
        await db.delete(schema.roundOptionResults).where(eq(schema.roundOptionResults.roundId, round.id));
        await db.delete(schema.roundOutcomes).where(eq(schema.roundOutcomes.roundId, round.id));
        await db.delete(schema.roundOptions).where(eq(schema.roundOptions.roundId, round.id));
        await db.delete(schema.pollRounds).where(eq(schema.pollRounds.id, round.id));
      }
      await db.delete(schema.participants).where(eq(schema.participants.pollId, id));
      await db.delete(schema.mutationRequests).where(eq(schema.mutationRequests.creatorId, creatorId));
      await db.delete(schema.polls).where(eq(schema.polls.id, id));
    }
    await pool?.end();
    if (priorSecret === undefined) delete process.env.GUEST_CREDENTIAL_SECRET;
    else process.env.GUEST_CREDENTIAL_SECRET = priorSecret;
  });

  it("isolates pre-vote suggestions and keeps them out of voting options", async () => {
    const proposal = await submitSuggestion(slug, roundId, guestA, { label: "  Green  " }, db);
    expect(proposal).toMatchObject({ label: "Green", status: "pending" });
    expect((await getMySuggestions(slug, roundId, guestA, db)).items).toMatchObject([{ id: proposal.id, status: "pending" }]);
    expect((await getMySuggestions(slug, roundId, guestB, db)).items).toEqual([]);
    expect((await getCurrentPublicPoll(slug, guestA, db)).round.options.map((item) => item.label)).toEqual(["Red", "Blue"]);
    await expect(submitSuggestion(slug, roundId, guestB, { label: " green " }, db)).rejects.toMatchObject({ code: "DUPLICATE_SUGGESTION" });
    await expect(submitSuggestion(slug, roundId, guestB, { label: "red" }, db)).rejects.toMatchObject({ code: "DUPLICATE_OPTION" });
    await expect(getModerationQueue(otherCreator, pollId!, roundId, "pending", 1, db)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("requires fresh fairness acknowledgement and preserves existing ballots", async () => {
    const staleQueue = await getModerationQueue(creatorId, pollId!, roundId, "pending", 1, db);
    expect(staleQueue.round.fairnessWarning).toBe(false);
    const before = await getCurrentPublicPoll(slug, guestA, db);
    await submitPublicBallot(slug, roundId, guestA, { optionIds: [before.round.options[0].id], expectedRevision: null }, db);
    const queue = await getModerationQueue(creatorId, pollId!, roundId, "pending", 1, db);
    expect(queue.round.fairnessWarning).toBe(true);
    const id = queue.items.find((item) => item.label === "Green")!.id;
    await expect(moderateSuggestion(creatorId, pollId!, roundId, id, "approve", { acknowledgeFairness: false }, db)).rejects.toMatchObject({ code: "FAIRNESS_CONFIRMATION_REQUIRED" });
    expect((await getMySuggestions(slug, roundId, guestA, db)).items[0].status).toBe("pending");
    const approved = await moderateSuggestion(creatorId, pollId!, roundId, id, "approve", { acknowledgeFairness: true }, db);
    expect(approved).toMatchObject({ suggestion: { status: "approved" }, option: { label: "Green", position: 3 } });
    expect(await moderateSuggestion(creatorId, pollId!, roundId, id, "approve", { acknowledgeFairness: true }, db)).toEqual(approved);
    await expect(moderateSuggestion(creatorId, pollId!, roundId, id, "decline", {}, db)).rejects.toMatchObject({ code: "SUGGESTION_RESOLVED" });
    const publicPoll = await getCurrentPublicPoll(slug, guestA, db);
    expect(publicPoll.round.options.map((item) => item.label)).toEqual(["Red", "Blue", "Green"]);
    expect(publicPoll.viewer.ballot?.optionIds).toEqual([before.round.options[0].id]);
    expect(publicPoll.results).toEqual({ state: "locked" });
    expect(await getPollManagement(creatorId, pollId!, undefined, db)).toMatchObject({ results: { ballotCount: 1, selectionCount: 1 }, round: { options: [{ selectionCount: 1 }, { selectionCount: 0 }, { selectionCount: 0 }] } });
  });

  it("declines terminally and permits a declined label to be proposed again", async () => {
    const first = await submitSuggestion(slug, roundId, guestB, { label: "Yellow" }, db);
    const declined = await moderateSuggestion(creatorId, pollId!, roundId, first.id, "decline", {}, db);
    expect(declined).toMatchObject({ suggestion: { status: "declined" } });
    expect(await moderateSuggestion(creatorId, pollId!, roundId, first.id, "decline", {}, db)).toEqual(declined);
    const second = await submitSuggestion(slug, roundId, guestA, { label: " yellow " }, db);
    expect(second.id).not.toBe(first.id);
    expect((await getMySuggestions(slug, roundId, guestB, db)).items.find((item) => item.id === first.id)?.status).toBe("declined");
  });

  it("serializes competing decisions for one suggestion", async () => {
    const proposal = await submitSuggestion(slug, roundId, guestB, { label: "Orange" }, db);
    const results = await Promise.allSettled([
      moderateSuggestion(creatorId, pollId!, roundId, proposal.id, "approve", { acknowledgeFairness: true }, db),
      moderateSuggestion(creatorId, pollId!, roundId, proposal.id, "decline", {}, db),
    ]);
    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((item) => item.status === "rejected")).toHaveLength(1);
    const rows = await db.select().from(schema.suggestions).where(eq(schema.suggestions.publicId, proposal.id));
    expect(["approved", "declined"]).toContain(rows[0].status);
    const options = await db.select().from(schema.roundOptions).where(eq(schema.roundOptions.roundId, rows[0].roundId));
    expect(options.filter((option) => option.label === "Orange")).toHaveLength(rows[0].status === "approved" ? 1 : 0);
  });

  it("keeps concurrent approval retries idempotent and accepts suggestions after voting", async () => {
    const initial = await getCurrentPublicPoll(slug, guestA, db);
    if (!initial.viewer.ballot)
      await submitPublicBallot(slug, roundId, guestA, { optionIds: [initial.round.options[0].id], expectedRevision: null }, db);
    const before = await getCurrentPublicPoll(slug, guestA, db);
    const afterVote = await submitSuggestion(slug, roundId, guestA, { label: "Cyan" }, db);
    expect(afterVote.status).toBe("pending");
    expect((await getCurrentPublicPoll(slug, guestA, db)).viewer.ballot).toEqual(before.viewer.ballot);

    const retries = await Promise.all([
      moderateSuggestion(creatorId, pollId!, roundId, afterVote.id, "approve", { acknowledgeFairness: true }, db),
      moderateSuggestion(creatorId, pollId!, roundId, afterVote.id, "approve", { acknowledgeFairness: true }, db),
    ]);
    expect(retries[0]).toEqual(retries[1]);
    const stored = await db.select().from(schema.suggestions).where(eq(schema.suggestions.publicId, afterVote.id));
    const options = await db.select().from(schema.roundOptions).where(eq(schema.roundOptions.roundId, stored[0].roundId));
    expect(stored[0].status).toBe("approved");
    expect(options.filter((option) => option.label === "Cyan")).toHaveLength(1);
    await expect(submitSuggestion(slug, roundId, guestB, { label: " cyan " }, db)).rejects.toMatchObject({ code: "DUPLICATE_OPTION" });
  });

  it("allows only one concurrent approval into the final option place", async () => {
    const published = await publishPoll(creatorId, {
      question: "M06 option capacity fixture", description: null,
      options: Array.from({ length: 9 }, (_, index) => ({ label: `Choice ${index + 1}` })),
      config: { votingMode: "single", maxSelections: 1, identityMode: "named", resultsVisibility: "always", allowVoteChanges: true, allowSuggestions: true },
      deadline: { kind: "duration", seconds: 3600 },
    }, crypto.randomUUID(), db);
    capacityPollId = published.pollId;
    await initializeGuest(published.slug, guestA, db);
    await initializeGuest(published.slug, guestB, db);
    const one = await submitSuggestion(published.slug, published.roundId, guestA, { label: "Final A" }, db);
    const two = await submitSuggestion(published.slug, published.roundId, guestB, { label: "Final B" }, db);
    const preVoteQueue = await getModerationQueue(creatorId, published.pollId, published.roundId, "pending", 1, db);
    expect(preVoteQueue.items.find((item) => item.id === one.id)?.attribution).toBeNull();
    const beforeVote = await getCurrentPublicPoll(published.slug, guestA, db);
    await submitPublicBallot(published.slug, published.roundId, guestA, {
      optionIds: [beforeVote.round.options[0].id], expectedRevision: null,
      identity: { displayName: "Alex", avatarSeed: "m06-alex", avatarStyle: "adventurer" },
    }, db);
    const namedQueue = await getModerationQueue(creatorId, published.pollId, published.roundId, "pending", 1, db);
    expect(namedQueue.items.find((item) => item.id === one.id)?.attribution?.displayName).toBe("Alex");
    const results = await Promise.allSettled([
      moderateSuggestion(creatorId, published.pollId, published.roundId, one.id, "approve", { acknowledgeFairness: false }, db),
      moderateSuggestion(creatorId, published.pollId, published.roundId, two.id, "approve", { acknowledgeFairness: false }, db),
    ]);
    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((item) => item.status === "rejected")).toHaveLength(1);
    const current = await getCurrentPublicPoll(published.slug, guestA, db);
    expect(current.round.options).toHaveLength(10);
    await expect(submitSuggestion(published.slug, published.roundId, guestA, { label: "Too late" }, db)).rejects.toMatchObject({ code: "OPTION_LIMIT_REACHED" });
    const pendingId = results[0].status === "fulfilled" ? two.id : one.id;
    const persistedRound = await db.select({ id: schema.pollRounds.id, openedAt: schema.pollRounds.openedAt }).from(schema.pollRounds).where(eq(schema.pollRounds.pollId, published.pollId));
    const expiredAt = new Date(Date.now() - 1_000);
    expect(expiredAt.getTime()).toBeGreaterThan(persistedRound[0].openedAt.getTime());
    await db.update(schema.pollRounds).set({ closesAt: expiredAt }).where(eq(schema.pollRounds.id, persistedRound[0].id));
    const mine = await getMySuggestions(published.slug, published.roundId, results[0].status === "fulfilled" ? guestB : guestA, db);
    expect(mine.roundClosed).toBe(true);
    expect(mine.items.find((item) => item.id === pendingId)).toMatchObject({ status: "pending", actionable: false });
    await expect(moderateSuggestion(creatorId, published.pollId, published.roundId, pendingId, "approve", { acknowledgeFairness: true }, db)).rejects.toMatchObject({ code: "ROUND_CLOSED" });
  });
});
