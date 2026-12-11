import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { eq } from "drizzle-orm";
import { IPv4WebSocket } from "@/tests/helpers/ipv4-websocket";
import * as schema from "@/lib/db/schema";
import { publishPoll } from "@/features/polls/services/publication.service";
import { getCurrentPublicPoll, initializeGuest, submitPublicBallot } from "@/features/voting/services/public-voting.service";
import { newGuestCredential } from "@/features/participants/utils/guest-credential";
import type { CreatePollInput } from "@/features/polls/schemas/publication";

const testUrl = process.env.TEST_DATABASE_URL;
const isolated = process.env.TIEBREAK_ISOLATED_DB === "YES" && !!testUrl && testUrl !== process.env.DATABASE_URL;
const describeDatabase = isolated ? describe : describe.skip;
neonConfig.webSocketConstructor = IPv4WebSocket;

describeDatabase("M05 public voting rules on PostgreSQL", () => {
  const creatorId = crypto.randomUUID();
  const priorSecret = process.env.GUEST_CREDENTIAL_SECRET;
  const pollIds: string[] = [];
  let pool: Pool;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  async function fixture(config: CreatePollInput["config"]) {
    const poll = await publishPoll(creatorId, {
      question: "M05 voting rules fixture",
      description: null,
      options: [{ label: "Red" }, { label: "Blue" }, { label: "Green" }],
      config,
      deadline: { kind: "manual" },
    }, crypto.randomUUID(), db);
    pollIds.push(poll.pollId);
    const view = await getCurrentPublicPoll(poll.slug, undefined, db);
    return { ...poll, optionIds: view.round.options.map((option) => option.id) };
  }

  beforeAll(() => {
    pool = new Pool({ connectionString: testUrl, max: 3 });
    db = drizzle({ client: pool, schema });
    process.env.GUEST_CREDENTIAL_SECRET = "test-only-guest-secret-with-at-least-32-characters";
  });

  afterAll(async () => {
    try {
      for (const pollId of pollIds) {
        const rounds = await db.select({ id: schema.pollRounds.id }).from(schema.pollRounds).where(eq(schema.pollRounds.pollId, pollId));
        for (const round of rounds) {
          await db.delete(schema.ballotSelections).where(eq(schema.ballotSelections.roundId, round.id));
          await db.delete(schema.ballots).where(eq(schema.ballots.roundId, round.id));
          await db.delete(schema.roundParticipants).where(eq(schema.roundParticipants.roundId, round.id));
          await db.delete(schema.roundOptionResults).where(eq(schema.roundOptionResults.roundId, round.id));
          await db.delete(schema.roundOutcomes).where(eq(schema.roundOutcomes.roundId, round.id));
          await db.delete(schema.roundOptions).where(eq(schema.roundOptions.roundId, round.id));
          await db.delete(schema.pollRounds).where(eq(schema.pollRounds.id, round.id));
        }
        await db.delete(schema.participants).where(eq(schema.participants.pollId, pollId));
        await db.delete(schema.polls).where(eq(schema.polls.id, pollId));
      }
      await db.delete(schema.mutationRequests).where(eq(schema.mutationRequests.creatorId, creatorId));
    } finally {
      await pool?.end();
      if (priorSecret === undefined) delete process.env.GUEST_CREDENTIAL_SECRET;
      else process.env.GUEST_CREDENTIAL_SECRET = priorSecret;
    }
  });

  it("enforces multiple selections, poll scope and revisions while always-visible results stay anonymous", async () => {
    const poll = await fixture({ votingMode: "multiple", maxSelections: 2, identityMode: "anonymous", resultsVisibility: "always", allowVoteChanges: true, allowSuggestions: false });
    const other = await fixture({ votingMode: "single", maxSelections: 1, identityMode: "anonymous", resultsVisibility: "after_vote", allowVoteChanges: true, allowSuggestions: false });
    const guest = newGuestCredential(process.env.GUEST_CREDENTIAL_SECRET!);
    expect((await getCurrentPublicPoll(poll.slug, undefined, db)).results).toMatchObject({ state: "visible", ballotCount: 0 });
    await initializeGuest(poll.slug, guest, db);
    for (const optionIds of [poll.optionIds, [poll.optionIds[0], poll.optionIds[0]], [other.optionIds[0]]]) {
      await expect(submitPublicBallot(poll.slug, poll.roundId, guest, { optionIds, expectedRevision: null }, db))
        .rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
    await expect(submitPublicBallot(poll.slug, "x".repeat(24), guest,
      { optionIds: [poll.optionIds[0]], expectedRevision: null }, db))
      .rejects.toMatchObject({ code: "ROUND_CHANGED" });
    const initial = await submitPublicBallot(poll.slug, poll.roundId, guest,
      { optionIds: poll.optionIds.slice(0, 2), expectedRevision: null }, db);
    expect(initial.data.results).toMatchObject({ ballotCount: 1, selectionCount: 2 });
    const attempts = await Promise.allSettled([
      submitPublicBallot(poll.slug, poll.roundId, guest, { optionIds: [poll.optionIds[0]], expectedRevision: 1 }, db),
      submitPublicBallot(poll.slug, poll.roundId, guest, { optionIds: [poll.optionIds[2]], expectedRevision: 1 }, db),
    ]);
    expect(attempts.filter((attempt) => attempt.status === "fulfilled")).toHaveLength(1);
    expect(attempts.find((attempt) => attempt.status === "rejected")).toMatchObject({ reason: { code: "BALLOT_REVISION_CONFLICT" } });
    const publicView = await getCurrentPublicPoll(poll.slug, undefined, db);
    expect(publicView.results).toMatchObject({ ballotCount: 1, selectionCount: 1 });
    expect(publicView.viewer).toMatchObject({ ballot: null, identity: null });
  });

  it("holds named after-close results, forbids changes and reveals the final snapshot after expiry", async () => {
    const poll = await fixture({ votingMode: "single", maxSelections: 1, identityMode: "named", resultsVisibility: "after_close", allowVoteChanges: false, allowSuggestions: false });
    const guest = newGuestCredential(process.env.GUEST_CREDENTIAL_SECRET!);
    await initializeGuest(poll.slug, guest, db);
    await expect(submitPublicBallot(poll.slug, poll.roundId, guest,
      { optionIds: [poll.optionIds[0]], expectedRevision: null }, db))
      .rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const identity = { displayName: "Alex", avatarSeed: "seed_123", avatarStyle: "adventurer" as const };
    const vote = await submitPublicBallot(poll.slug, poll.roundId, guest,
      { optionIds: [poll.optionIds[0]], expectedRevision: null, identity }, db);
    expect(vote.data.viewer.identity).toEqual(identity);
    expect(vote.data.results).toEqual({ state: "locked" });
    await expect(submitPublicBallot(poll.slug, poll.roundId, guest,
      { optionIds: [poll.optionIds[1]], expectedRevision: 1 }, db))
      .rejects.toMatchObject({ code: "VOTE_CHANGES_DISABLED" });
    await expect(submitPublicBallot(poll.slug, poll.roundId, guest,
      { optionIds: [poll.optionIds[0]], expectedRevision: 1, identity: { ...identity, displayName: "Other" } }, db))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await getCurrentPublicPoll(poll.slug, undefined, db)).results).toEqual({ state: "locked" });
    const round = await db.query.pollRounds.findFirst({ where: eq(schema.pollRounds.pollId, poll.pollId) });
    expect(round).toBeDefined();
    await db.update(schema.pollRounds).set({ openedAt: new Date(Date.now() - 7_200_000), closesAt: new Date(Date.now() - 3_600_000) }).where(eq(schema.pollRounds.id, round!.id));
    await expect(submitPublicBallot(poll.slug, poll.roundId, guest,
      { optionIds: [poll.optionIds[1]], expectedRevision: 1 }, db))
      .rejects.toMatchObject({ code: "ROUND_CLOSED" });
    const closed = await getCurrentPublicPoll(poll.slug, undefined, db);
    expect(closed.round.status).toBe("closed");
    expect(closed.results).toMatchObject({ state: "visible", ballotCount: 1, selectionCount: 1, outcome: "winner" });
    expect(closed.viewer.identity).toBeNull();
    expect(JSON.stringify(closed)).not.toContain("Alex");
    expect((await getCurrentPublicPoll(poll.slug, guest, db)).results).toEqual(closed.results);
  });
});
