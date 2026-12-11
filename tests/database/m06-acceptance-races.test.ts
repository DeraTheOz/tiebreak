import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { eq, sql } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import { IPv4WebSocket } from "@/tests/helpers/ipv4-websocket";
import { publishPoll } from "@/features/polls/services/publication.service";
import { initializeGuest, getCurrentPublicPoll } from "@/features/voting/services/public-voting.service";
import { newGuestCredential, guestHashForPoll } from "@/features/participants/utils/guest-credential";
import { createRoundParticipant, findParticipant } from "@/features/participants/repositories/participants.repository";
import { submitSuggestion, moderateSuggestion, getMySuggestions } from "@/features/suggestions/services/suggestions.service";
import { finalizeExpiredRound } from "@/features/rounds/services/finalize-round";
import { lockPoll } from "@/features/polls/repositories/polls.repository";
import { inPollTransaction } from "@/features/polls/services/poll-transaction";
import { appendRoundOption } from "@/features/rounds/repositories/rounds.repository";
import { approveSuggestion } from "@/features/suggestions/repositories/suggestions.repository";
import type { Transaction } from "@/lib/db/transaction";

const testUrl = process.env.TEST_DATABASE_URL;
const isolated = process.env.TIEBREAK_ISOLATED_DB === "YES" && !!testUrl && testUrl !== process.env.DATABASE_URL;
const describeDatabase = isolated ? describe : describe.skip;
neonConfig.webSocketConstructor = IPv4WebSocket;

describeDatabase("M06 controlled PostgreSQL acceptance races", () => {
  const creatorId = randomUUID();
  const priorSecret = process.env.GUEST_CREDENTIAL_SECRET;
  const pollIds: string[] = [];
  let pool: Pool;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeAll(() => {
    pool = new Pool({ connectionString: testUrl, max: 5 });
    db = drizzle({ client: pool, schema });
    process.env.GUEST_CREDENTIAL_SECRET = "m06-acceptance-guest-secret-at-least-32-characters";
  });

  afterAll(async () => {
    for (const pollId of pollIds) {
      const rounds = await db.select({ id: schema.pollRounds.id }).from(schema.pollRounds).where(eq(schema.pollRounds.pollId, pollId));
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
      await db.delete(schema.participants).where(eq(schema.participants.pollId, pollId));
      await db.delete(schema.polls).where(eq(schema.polls.id, pollId));
    }
    await db.delete(schema.mutationRequests).where(eq(schema.mutationRequests.creatorId, creatorId));
    await pool?.end();
    if (priorSecret === undefined) delete process.env.GUEST_CREDENTIAL_SECRET;
    else process.env.GUEST_CREDENTIAL_SECRET = priorSecret;
  }, 180_000);

  async function fixture(allowVoteChanges = false) {
    const published = await publishPoll(creatorId, {
      question: `M06 race ${randomUUID()}`, description: null,
      options: [{ label: "Red" }, { label: "Blue" }],
      config: { votingMode: "single", maxSelections: 1, identityMode: "anonymous", resultsVisibility: "always", allowVoteChanges, allowSuggestions: true },
      deadline: { kind: "duration", seconds: 3600 },
    }, randomUUID(), db);
    pollIds.push(published.pollId);
    const guestA = newGuestCredential(process.env.GUEST_CREDENTIAL_SECRET!);
    const guestB = newGuestCredential(process.env.GUEST_CREDENTIAL_SECRET!);
    await initializeGuest(published.slug, guestA, db);
    await initializeGuest(published.slug, guestB, db);
    return { ...published, guestA, guestB };
  }

  /** Hold the same row lock used by ballot, moderation, and finalization services. */
  async function holdPoll(pollId: string, work?: (tx: Transaction) => Promise<void>) {
    let release!: () => void;
    let locked!: () => void;
    let backendPid = 0;
    const released = new Promise<void>((resolve) => { release = resolve; });
    const acquired = new Promise<void>((resolve) => { locked = resolve; });
    const transaction = db.transaction(async (tx) => {
      expect(await lockPoll(tx, pollId)).toBe(true);
      const result = await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`);
      backendPid = result.rows[0].pid;
      if (work) await work(tx);
      locked();
      await released;
    });
    await acquired;
    return { backendPid, release: async () => { release(); await transaction; } };
  }

  async function waitForBlocked(backendPid: number, count: number) {
    const until = Date.now() + 60_000;
    while (Date.now() < until) {
      const result = await db.execute<{ blocked: number }>(sql`
        with recursive waiters as (
          select pid from pg_stat_activity where ${backendPid} = any(pg_blocking_pids(pid))
          union
          select activity.pid from pg_stat_activity activity
          join waiters on waiters.pid = any(pg_blocking_pids(activity.pid))
        )
        select count(*)::int as blocked from waiters
      `);
      if (result.rows[0].blocked >= count) return;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error(`Expected ${count} transaction(s) waiting on poll lock.`);
  }

  it("allows only one equivalent normalized suggestion before approval", async () => {
    const f = await fixture();
    const attempted = await Promise.allSettled([
      submitSuggestion(f.slug, f.roundId, f.guestA, { label: "  GREEN  " }, db),
      submitSuggestion(f.slug, f.roundId, f.guestB, { label: "green" }, db),
    ]);
    expect(attempted.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    const accepted = attempted.find((item) => item.status === "fulfilled");
    if (!accepted || accepted.status !== "fulfilled") throw new Error("No suggestion persisted.");
    await moderateSuggestion(creatorId, f.pollId, f.roundId, accepted.value.id, "approve", { acknowledgeFairness: false }, db);
    const options = (await getCurrentPublicPoll(f.slug, f.guestA, db)).round.options;
    expect(options.filter((item) => item.label.toLowerCase() === "green")).toHaveLength(1);
    await expect(submitSuggestion(f.slug, f.roundId, f.guestB, { label: "Green" }, db)).rejects.toMatchObject({ code: "DUPLICATE_OPTION" });
  }, 180_000);

  it("rechecks fairness after a ballot commits ahead of approval", async () => {
    const f = await fixture();
    const suggestion = await submitSuggestion(f.slug, f.roundId, f.guestA, { label: "Green" }, db);
    const publicPoll = await getCurrentPublicPoll(f.slug, f.guestB, db);
    const round = (await db.select({ id: schema.pollRounds.id }).from(schema.pollRounds).where(eq(schema.pollRounds.publicId, f.roundId)))[0];
    const participant = await findParticipant(db, f.pollId, guestHashForPoll(f.pollId, f.guestB)!);
    if (!participant) throw new Error("Guest fixture missing.");
    const held = await holdPoll(f.pollId, async (tx) => {
      await createRoundParticipant(tx, { pollId: f.pollId, roundId: round.id, participantId: participant.id, displayName: null, avatarSeed: null, avatarStyle: null });
      const ballot = (await tx.insert(schema.ballots).values({ roundId: round.id, participantId: participant.id }).returning({ id: schema.ballots.id }))[0];
      const option = (await tx.select({ id: schema.roundOptions.id }).from(schema.roundOptions).where(eq(schema.roundOptions.publicId, publicPoll.round.options[0].id)))[0];
      await tx.insert(schema.ballotSelections).values({ roundId: round.id, ballotId: ballot.id, optionId: option.id });
    });
    try {
      const approval = moderateSuggestion(creatorId, f.pollId, f.roundId, suggestion.id, "approve", { acknowledgeFairness: false }, db).catch((error: unknown) => error);
      await waitForBlocked(held.backendPid, 1);
      await held.release();
      await expect(approval).resolves.toMatchObject({ code: "FAIRNESS_CONFIRMATION_REQUIRED" });
      expect((await getMySuggestions(f.slug, f.roundId, f.guestA, db)).items[0].status).toBe("pending");
    } finally {
      await held.release();
    }
  }, 180_000);

  it("rejects moderation when its lock wait crosses the deadline", async () => {
    const f = await fixture();
    const suggestion = await submitSuggestion(f.slug, f.roundId, f.guestA, { label: "Green" }, db);
    const held = await holdPoll(f.pollId);
    try {
      const approval = moderateSuggestion(creatorId, f.pollId, f.roundId, suggestion.id, "approve", { acknowledgeFairness: false }, db).catch((error: unknown) => error);
      await waitForBlocked(held.backendPid, 1);
      await db.update(schema.pollRounds).set({ closesAt: new Date(Date.now() - 1_000) }).where(eq(schema.pollRounds.publicId, f.roundId));
      await held.release();
      await expect(approval).resolves.toMatchObject({ code: "ROUND_CLOSED" });
      const round = await db.select().from(schema.pollRounds).where(eq(schema.pollRounds.publicId, f.roundId));
      expect(round[0].status).toBe("closed");
      expect((await getCurrentPublicPoll(f.slug, f.guestA, db)).round.options).toHaveLength(2);
    } finally {
      await held.release();
    }
  }, 180_000);

  it("keeps the deadline snapshot consistent while moderation and finalization compete", async () => {
    const f = await fixture();
    const suggestion = await submitSuggestion(f.slug, f.roundId, f.guestA, { label: "Green" }, db);
    const held = await holdPoll(f.pollId);
    try {
      const approval = moderateSuggestion(creatorId, f.pollId, f.roundId, suggestion.id, "approve", { acknowledgeFairness: false }, db).catch((error: unknown) => error);
      const roundId = (await db.select({ id: schema.pollRounds.id }).from(schema.pollRounds).where(eq(schema.pollRounds.publicId, f.roundId)))[0].id;
      const finalization = inPollTransaction(f.pollId, (tx, checkedAt) => finalizeExpiredRound(tx, f.pollId, roundId, checkedAt), db);
      await waitForBlocked(held.backendPid, 2);
      await db.update(schema.pollRounds).set({ closesAt: new Date(Date.now() - 1_000) }).where(eq(schema.pollRounds.publicId, f.roundId));
      await held.release();
      await expect(approval).resolves.toMatchObject({ code: "ROUND_CLOSED" });
      await finalization;
      const outcome = await db.select().from(schema.roundOutcomes).where(eq(schema.roundOutcomes.roundId, roundId));
      const options = (await getCurrentPublicPoll(f.slug, f.guestA, db)).round.options;
      expect(outcome).toHaveLength(1);
      expect(options).toHaveLength(2);
      expect((await getMySuggestions(f.slug, f.roundId, f.guestA, db)).items[0].status).toBe("pending");
    } finally {
      await held.release();
    }
  }, 180_000);

  it("rolls back an option insert when PostgreSQL rejects approval persistence", async () => {
    const f = await fixture();
    const suggestion = await submitSuggestion(f.slug, f.roundId, f.guestA, { label: "Green" }, db);
    const round = (await db.select({ id: schema.pollRounds.id }).from(schema.pollRounds).where(eq(schema.pollRounds.publicId, f.roundId)))[0];
    const stored = (await db.select({ id: schema.suggestions.id }).from(schema.suggestions).where(eq(schema.suggestions.publicId, suggestion.id)))[0];
    await expect(inPollTransaction(f.pollId, async (tx, checkedAt) => {
      const option = await appendRoundOption(tx, { publicId: randomUUID().replaceAll("-", "").slice(0, 24), roundId: round.id, label: "Green", normalizedLabel: "green", position: 3 });
      await approveSuggestion(tx, stored.id, option.id, "invalid-creator-uuid", checkedAt);
    }, db)).rejects.toThrow();
    expect((await db.select().from(schema.suggestions).where(eq(schema.suggestions.id, stored.id)))[0].status).toBe("pending");
    expect((await db.select().from(schema.roundOptions).where(eq(schema.roundOptions.roundId, round.id))).map((item) => item.label)).toEqual(["Red", "Blue"]);
  }, 180_000);
});
