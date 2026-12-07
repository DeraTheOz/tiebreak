import "server-only";

import { eq, sql } from "drizzle-orm";
import { polls } from "@/lib/db/schema";
import type { DbExecutor, Transaction } from "@/lib/db/transaction";

/** Lock the poll before any round-scoped write so competing mutations serialize. */
export async function lockPoll(tx: Transaction, pollId: string) {
  const rows = await tx
    .select({ id: polls.id })
    .from(polls)
    .where(eq(polls.id, pollId))
    .for("update");
  return rows.length === 1;
}

export async function findOwnedPoll(
  executor: DbExecutor,
  pollId: string,
  creatorId: string,
) {
  const rows = await executor
    .select()
    .from(polls)
    .where(eq(polls.id, pollId))
    .limit(1);
  return rows[0]?.creatorId === creatorId ? rows[0] : null;
}

export async function findPollBySlug(executor: DbExecutor, slug: string) {
  const rows = await executor.select().from(polls).where(eq(polls.slug, slug)).limit(1);
  return rows[0] ?? null;
}

/** PostgreSQL now() is pinned to transaction start and may predate a lock wait. */
export async function sampleDatabaseClock(tx: Transaction) {
  const result = await tx.execute<{ instant: string }>(
    sql`SELECT clock_timestamp() AS instant`,
  );
  const instant = new Date(result.rows[0].instant);
  if (Number.isNaN(instant.getTime()))
    throw new Error("INVALID_DATABASE_CLOCK");
  return instant;
}
