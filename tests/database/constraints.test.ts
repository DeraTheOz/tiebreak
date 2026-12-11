import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { IPv4WebSocket } from "@/tests/helpers/ipv4-websocket";
import { eq, sql } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import { inPollTransaction } from "@/features/polls/services/poll-transaction";
import {
  lockPoll,
  sampleDatabaseClock,
} from "@/features/polls/repositories/polls.repository";
import { finalizeExpiredRound } from "@/features/rounds/services/finalize-round";

const testUrl = process.env.TEST_DATABASE_URL;
const isolated =
  process.env.TIEBREAK_ISOLATED_DB === "YES" &&
  !!testUrl &&
  testUrl !== process.env.DATABASE_URL;
const describeDatabase = isolated ? describe : describe.skip;

neonConfig.webSocketConstructor = IPv4WebSocket;

describeDatabase("real PostgreSQL foundation", () => {
  let pool: Pool;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeAll(async () => {
    pool = new Pool({ connectionString: testUrl, max: 3 });
    db = drizzle({ client: pool, schema });
    const tables = await db.execute<{ count: string }>(
      "select count(*)::text as count from information_schema.tables where table_schema='public' and table_name in ('polls','mutation_requests')",
    );
    if (tables.rows[0].count !== "2")
      throw new Error(
        "Apply the reviewed migration to TEST_DATABASE_URL before database tests.",
      );
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("enforces one active round and rolls back a failed transaction", async () => {
    const pollId = crypto.randomUUID();
    const round = (number: number, publicId: string) => ({
      pollId,
      publicId,
      roundNumber: number,
      kind: "original" as const,
      status: "active" as const,
      votingMode: "single" as const,
      maxSelections: 1,
      identityMode: "anonymous" as const,
      resultsVisibility: "after_vote" as const,
      allowVoteChanges: true,
      allowSuggestions: false,
      openedAt: new Date(),
    });
    await db
      .insert(schema.polls)
      .values({
        id: pollId,
        creatorId: crypto.randomUUID(),
        slug: crypto.randomUUID(),
        question: "Test?",
      });
    try {
      await expect(
        db.transaction(async (tx) => {
          const firstId = crypto.randomUUID();
          await tx
            .insert(schema.pollRounds)
            .values({ ...round(1, crypto.randomUUID()), id: firstId });
          await tx
            .insert(schema.pollRounds)
            .values({
              ...round(2, crypto.randomUUID()),
              kind: "reopened",
              sourceRoundId: firstId,
            });
        }),
      ).rejects.toThrow();
      const rows = await db
        .select()
        .from(schema.pollRounds)
        .where(eq(schema.pollRounds.pollId, pollId));
      expect(rows).toHaveLength(0);
    } finally {
      // The fixture owns this poll and no other test data.
      await db.delete(schema.polls).where(eq(schema.polls.id, pollId));
    }
  });

  it("passes the locked transaction to repositories and samples clock after lock", async () => {
    const pollId = crypto.randomUUID();
    await db
      .insert(schema.polls)
      .values({
        id: pollId,
        creatorId: crypto.randomUUID(),
        slug: crypto.randomUUID(),
        question: "Test?",
      });
    try {
      const checked = await inPollTransaction(
        pollId,
        async (tx, instant) => {
          const rows = await tx
            .select()
            .from(schema.polls)
            .where(eq(schema.polls.id, pollId));
          expect(rows).toHaveLength(1);
          return instant;
        },
        db,
      );
      expect(checked).toBeInstanceOf(Date);
    } finally {
      await db.delete(schema.polls).where(eq(schema.polls.id, pollId));
    }
  });

  it("rejects duplicate ballots, duplicate selections and cross-round options", async () => {
    await expect(
      db.transaction(async (tx) => {
        const pollId = crypto.randomUUID();
        const otherPollId = crypto.randomUUID();
        const roundId = crypto.randomUUID();
        const otherRoundId = crypto.randomUUID();
        const participantId = crypto.randomUUID();
        const ballotId = crypto.randomUUID();
        const optionId = crypto.randomUUID();
        const otherOptionId = crypto.randomUUID();
        const baseRound = {
          status: "active" as const,
          kind: "original" as const,
          roundNumber: 1,
          votingMode: "single" as const,
          maxSelections: 1,
          identityMode: "anonymous" as const,
          resultsVisibility: "after_vote" as const,
          allowVoteChanges: true,
          allowSuggestions: false,
          openedAt: new Date(),
        };

        await tx.insert(schema.polls).values([
          {
            id: pollId,
            creatorId: crypto.randomUUID(),
            slug: crypto.randomUUID(),
            question: "A?",
          },
          {
            id: otherPollId,
            creatorId: crypto.randomUUID(),
            slug: crypto.randomUUID(),
            question: "B?",
          },
        ]);
        await tx.insert(schema.pollRounds).values([
          { ...baseRound, id: roundId, pollId, publicId: crypto.randomUUID() },
          {
            ...baseRound,
            id: otherRoundId,
            pollId: otherPollId,
            publicId: crypto.randomUUID(),
          },
        ]);
        await tx.insert(schema.roundOptions).values([
          {
            id: optionId,
            roundId,
            publicId: crypto.randomUUID(),
            label: "A",
            normalizedLabel: "a",
            position: 1,
          },
          {
            roundId,
            publicId: crypto.randomUUID(),
            label: "B",
            normalizedLabel: "b",
            position: 2,
          },
          {
            id: otherOptionId,
            roundId: otherRoundId,
            publicId: crypto.randomUUID(),
            label: "C",
            normalizedLabel: "c",
            position: 1,
          },
          {
            roundId: otherRoundId,
            publicId: crypto.randomUUID(),
            label: "D",
            normalizedLabel: "d",
            position: 2,
          },
        ]);
        await expect(
          tx.transaction(async (inner) => {
            await inner
              .insert(schema.roundOptions)
              .values({
                roundId,
                publicId: crypto.randomUUID(),
                label: " a ",
                normalizedLabel: "a",
                position: 3,
              });
          }),
        ).rejects.toThrow();
        await expect(
          tx.transaction(async (inner) => {
            await inner
              .insert(schema.roundOptions)
              .values({
                roundId,
                publicId: crypto.randomUUID(),
                label: "E",
                normalizedLabel: "e",
                position: 1,
              });
          }),
        ).rejects.toThrow();
        await tx
          .insert(schema.participants)
          .values({
            id: participantId,
            pollId,
            credentialHash: Buffer.alloc(32, 1),
          });
        await tx
          .insert(schema.roundParticipants)
          .values({ pollId, roundId, participantId });
        await tx
          .insert(schema.ballots)
          .values({ id: ballotId, roundId, participantId });
        await tx
          .insert(schema.ballotSelections)
          .values({ roundId, ballotId, optionId });

        await expect(
          tx.transaction(async (inner) => {
            await inner
              .insert(schema.ballots)
              .values({ roundId, participantId });
          }),
        ).rejects.toThrow();
        await expect(
          tx.transaction(async (inner) => {
            await inner
              .insert(schema.ballotSelections)
              .values({ roundId, ballotId, optionId });
          }),
        ).rejects.toThrow();
        await expect(
          tx.transaction(async (inner) => {
            await inner
              .insert(schema.ballotSelections)
              .values({ roundId, ballotId, optionId: otherOptionId });
          }),
        ).rejects.toThrow();
        throw new Error("rollback fixture");
      }),
    ).rejects.toThrow("rollback fixture");
  });

  it("keeps idempotency keys unique within creator and operation", async () => {
    await expect(
      db.transaction(async (tx) => {
        const creatorId = crypto.randomUUID();
        const input = {
          creatorId,
          operation: "publish" as const,
          key: crypto.randomUUID(),
          requestHash: Buffer.alloc(32, 1),
          responseReference: {
            pollId: crypto.randomUUID(),
            roundId: crypto.randomUUID(),
          },
        };
        await tx.insert(schema.mutationRequests).values(input);
        await expect(
          tx.transaction(async (inner) => {
            await inner.insert(schema.mutationRequests).values(input);
          }),
        ).rejects.toThrow();
        throw new Error("rollback fixture");
      }),
    ).rejects.toThrow("rollback fixture");
  });

  it("blocks a competing connection on the same poll row", async () => {
    const pollId = crypto.randomUUID();
    await db
      .insert(schema.polls)
      .values({
        id: pollId,
        creatorId: crypto.randomUUID(),
        slug: crypto.randomUUID(),
        question: "Lock?",
      });
    try {
      await db.transaction(async (first) => {
        expect(await lockPoll(first, pollId)).toBe(true);
        await expect(
          db.transaction(async (second) => {
            await second.execute(sql`SET LOCAL lock_timeout = '200ms'`);
            await lockPoll(second, pollId);
          }),
        ).rejects.toThrow();
      });
      expect(
        await inPollTransaction(
          pollId,
          async (_tx, checkedAt) => checkedAt,
          db,
        ),
      ).toBeInstanceOf(Date);
    } finally {
      await db.delete(schema.polls).where(eq(schema.polls.id, pollId));
    }
  });

  it("serializes competing active-round inserts across connections", async () => {
    const pollId = crypto.randomUUID();
    const firstId = crypto.randomUUID();
    const base = {
      pollId,
      status: "active" as const,
      votingMode: "single" as const,
      maxSelections: 1,
      identityMode: "anonymous" as const,
      resultsVisibility: "after_vote" as const,
      allowVoteChanges: true,
      allowSuggestions: false,
      openedAt: new Date(),
    };
    await db
      .insert(schema.polls)
      .values({
        id: pollId,
        creatorId: crypto.randomUUID(),
        slug: crypto.randomUUID(),
        question: "Concurrent rounds?",
      });
    try {
      await db.transaction(async (first) => {
        await first
          .insert(schema.pollRounds)
          .values({
            ...base,
            id: firstId,
            publicId: crypto.randomUUID(),
            roundNumber: 1,
            kind: "original",
          });
        await expect(
          db.transaction(async (second) => {
            await second.execute(sql`SET LOCAL lock_timeout = '250ms'`);
            await second
              .insert(schema.pollRounds)
              .values({
                ...base,
                publicId: crypto.randomUUID(),
                roundNumber: 2,
                kind: "reopened",
                sourceRoundId: firstId,
              });
          }),
        ).rejects.toThrow();
      });
      await expect(
        db
          .insert(schema.pollRounds)
          .values({
            ...base,
            publicId: crypto.randomUUID(),
            roundNumber: 2,
            kind: "reopened",
            sourceRoundId: firstId,
          }),
      ).rejects.toThrow();
      await expect(
        db
          .insert(schema.pollRounds)
          .values({
            ...base,
            publicId: crypto.randomUUID(),
            roundNumber: 1,
            kind: "original",
            status: "closed",
            closedAt: new Date(),
            closureReason: "manual",
          }),
      ).rejects.toThrow();
    } finally {
      await db
        .delete(schema.pollRounds)
        .where(eq(schema.pollRounds.id, firstId));
      await db.delete(schema.polls).where(eq(schema.polls.id, pollId));
    }
  });

  it("serializes duplicate ballot inserts across connections", async () => {
    const pollId = crypto.randomUUID();
    const roundId = crypto.randomUUID();
    const participantId = crypto.randomUUID();
    await db
      .insert(schema.polls)
      .values({
        id: pollId,
        creatorId: crypto.randomUUID(),
        slug: crypto.randomUUID(),
        question: "One ballot?",
      });
    try {
      await db
        .insert(schema.pollRounds)
        .values({
          id: roundId,
          pollId,
          publicId: crypto.randomUUID(),
          roundNumber: 1,
          kind: "original",
          status: "active",
          votingMode: "single",
          maxSelections: 1,
          identityMode: "anonymous",
          resultsVisibility: "after_vote",
          allowVoteChanges: true,
          allowSuggestions: false,
          openedAt: new Date(),
        });
      await db
        .insert(schema.participants)
        .values({
          id: participantId,
          pollId,
          credentialHash: Buffer.alloc(32, 2),
        });
      await db
        .insert(schema.roundParticipants)
        .values({ roundId, pollId, participantId });
      await db.transaction(async (first) => {
        await first.insert(schema.ballots).values({ roundId, participantId });
        await expect(
          db.transaction(async (second) => {
            await second.execute(sql`SET LOCAL lock_timeout = '250ms'`);
            await second
              .insert(schema.ballots)
              .values({ roundId, participantId });
          }),
        ).rejects.toThrow();
      });
      await expect(
        db.insert(schema.ballots).values({ roundId, participantId }),
      ).rejects.toThrow();
    } finally {
      await db
        .delete(schema.ballots)
        .where(eq(schema.ballots.roundId, roundId));
      await db
        .delete(schema.roundParticipants)
        .where(eq(schema.roundParticipants.roundId, roundId));
      await db
        .delete(schema.participants)
        .where(eq(schema.participants.id, participantId));
      await db
        .delete(schema.pollRounds)
        .where(eq(schema.pollRounds.id, roundId));
      await db.delete(schema.polls).where(eq(schema.polls.id, pollId));
    }
  });

  it("persists deadline finalization before reporting an expired round", async () => {
    const pollId = crypto.randomUUID();
    const roundId = crypto.randomUUID();
    const openedAt = new Date(Date.now() - 120_000);
    const closesAt = new Date(Date.now() - 60_000);
    await db
      .insert(schema.polls)
      .values({
        id: pollId,
        creatorId: crypto.randomUUID(),
        slug: crypto.randomUUID(),
        question: "Deadline?",
      });
    try {
      await db
        .insert(schema.pollRounds)
        .values({
          id: roundId,
          pollId,
          publicId: crypto.randomUUID(),
          roundNumber: 1,
          kind: "original",
          status: "active",
          votingMode: "single",
          maxSelections: 1,
          identityMode: "anonymous",
          resultsVisibility: "after_vote",
          allowVoteChanges: true,
          allowSuggestions: false,
          openedAt,
          closesAt,
        });
      await db.insert(schema.roundOptions).values([
        {
          roundId,
          publicId: crypto.randomUUID(),
          label: "A",
          normalizedLabel: "a",
          position: 1,
        },
        {
          roundId,
          publicId: crypto.randomUUID(),
          label: "B",
          normalizedLabel: "b",
          position: 2,
        },
      ]);
      const result = await inPollTransaction(
        pollId,
        (tx, checkedAt) => finalizeExpiredRound(tx, pollId, roundId, checkedAt),
        db,
      );
      expect(result.state).toBe("closed");
      const [round] = await db
        .select()
        .from(schema.pollRounds)
        .where(eq(schema.pollRounds.id, roundId));
      const [outcome] = await db
        .select()
        .from(schema.roundOutcomes)
        .where(eq(schema.roundOutcomes.roundId, roundId));
      expect(round.closedAt).toEqual(closesAt);
      expect(outcome.outcomeKind).toBe("no_votes");
      expect(outcome.finalizedAt.getTime()).toBeGreaterThan(closesAt.getTime());
      expect(
        await db
          .select()
          .from(schema.roundOptionResults)
          .where(eq(schema.roundOptionResults.roundId, roundId)),
      ).toHaveLength(2);
    } finally {
      await db
        .delete(schema.roundOptionResults)
        .where(eq(schema.roundOptionResults.roundId, roundId));
      await db
        .delete(schema.roundOutcomes)
        .where(eq(schema.roundOutcomes.roundId, roundId));
      await db
        .delete(schema.roundOptions)
        .where(eq(schema.roundOptions.roundId, roundId));
      await db
        .delete(schema.pollRounds)
        .where(eq(schema.pollRounds.id, roundId));
      await db.delete(schema.polls).where(eq(schema.polls.id, pollId));
    }
  });

  it("checks the database deadline after a competing poll lock is released", async () => {
    const pollId = crypto.randomUUID();
    const roundId = crypto.randomUUID();
    const clock = await db.execute<{ instant: string }>(
      sql`SELECT clock_timestamp() AS instant`,
    );
    const startedAt = new Date(clock.rows[0].instant);
    let closesAt = new Date(startedAt.getTime() + 60_000);
    await db
      .insert(schema.polls)
      .values({
        id: pollId,
        creatorId: crypto.randomUUID(),
        slug: crypto.randomUUID(),
        question: "Lock deadline?",
      });
    try {
      await db
        .insert(schema.pollRounds)
        .values({
          id: roundId,
          pollId,
          publicId: crypto.randomUUID(),
          roundNumber: 1,
          kind: "original",
          status: "active",
          votingMode: "single",
          maxSelections: 1,
          identityMode: "anonymous",
          resultsVisibility: "after_vote",
          allowVoteChanges: true,
          allowSuggestions: false,
          openedAt: new Date(startedAt.getTime() - 1_000),
          closesAt,
        });
      await db.insert(schema.roundOptions).values([
        {
          roundId,
          publicId: crypto.randomUUID(),
          label: "A",
          normalizedLabel: "a",
          position: 1,
        },
        {
          roundId,
          publicId: crypto.randomUUID(),
          label: "B",
          normalizedLabel: "b",
          position: 2,
        },
      ]);
      const latestClock = await db.execute<{ instant: string }>(
        sql`SELECT clock_timestamp() AS instant`,
      );
      closesAt = new Date(
        new Date(latestClock.rows[0].instant).getTime() + 5_000,
      );
      await db
        .update(schema.pollRounds)
        .set({ closesAt })
        .where(eq(schema.pollRounds.id, roundId));
      let signalReady!: (pid: number) => void;
      const ready = new Promise<number>((resolve) => {
        signalReady = resolve;
      });
      let waitingWork!: Promise<{ checkedAt: Date; state: string }>;
      await db.transaction(async (first) => {
        await lockPoll(first, pollId);
        waitingWork = db.transaction(async (second) => {
          const pid = await second.execute<{ pid: number }>(
            sql`SELECT pg_backend_pid() AS pid`,
          );
          signalReady(pid.rows[0].pid);
          await lockPoll(second, pollId);
          const checkedAt = await sampleDatabaseClock(second);
          const result = await finalizeExpiredRound(
            second,
            pollId,
            roundId,
            checkedAt,
          );
          return { checkedAt, state: result.state };
        });
        const pid = await ready;
        let observedWait = false;
        for (let attempt = 0; attempt < 30; attempt++) {
          const activity = await first.execute<{ waiting: boolean }>(
            sql`SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE pid = ${pid} AND wait_event_type = 'Lock') AS waiting`,
          );
          if (activity.rows[0].waiting) {
            observedWait = true;
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
        expect(observedWait).toBe(true);
        // Hold the lock until the configured deadline, then let the other transaction read the clock.
        await first.execute(
          sql`SELECT pg_sleep_until(${closesAt.toISOString()}::timestamptz)`,
        );
      });
      const result = await waitingWork;
      expect(result.checkedAt.getTime()).toBeGreaterThanOrEqual(
        closesAt.getTime(),
      );
      expect(result.state).toBe("closed");
    } finally {
      await db
        .delete(schema.roundOptionResults)
        .where(eq(schema.roundOptionResults.roundId, roundId));
      await db
        .delete(schema.roundOutcomes)
        .where(eq(schema.roundOutcomes.roundId, roundId));
      await db
        .delete(schema.roundOptions)
        .where(eq(schema.roundOptions.roundId, roundId));
      await db
        .delete(schema.pollRounds)
        .where(eq(schema.pollRounds.id, roundId));
      await db.delete(schema.polls).where(eq(schema.polls.id, pollId));
    }
  }, 60000);
});
