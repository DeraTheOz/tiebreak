import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { pollRounds, roundOptions } from "@/lib/db/schema";
import type { DbExecutor, Transaction } from "@/lib/db/transaction";

export async function findRound(
  executor: DbExecutor,
  pollId: string,
  roundId: string,
) {
  const rows = await executor
    .select()
    .from(pollRounds)
    .where(and(eq(pollRounds.pollId, pollId), eq(pollRounds.id, roundId)))
    .limit(1);
  return rows[0] ?? null;
}

export async function findLatestRound(executor: DbExecutor, pollId: string) {
  const rows = await executor
    .select()
    .from(pollRounds)
    .where(eq(pollRounds.pollId, pollId))
    .orderBy(desc(pollRounds.roundNumber))
    .limit(1);
  return rows[0] ?? null;
}

export async function findRoundByPublicId(
  executor: DbExecutor,
  pollId: string,
  publicId: string,
) {
  const rows = await executor
    .select()
    .from(pollRounds)
    .where(
      and(eq(pollRounds.pollId, pollId), eq(pollRounds.publicId, publicId)),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function listRoundOptions(executor: DbExecutor, roundId: string) {
  return executor
    .select()
    .from(roundOptions)
    .where(eq(roundOptions.roundId, roundId))
    .orderBy(roundOptions.position);
}

export async function appendRoundOption(
  executor: DbExecutor,
  input: {
    publicId: string;
    roundId: string;
    label: string;
    normalizedLabel: string;
    position: number;
  },
) {
  const rows = await executor.insert(roundOptions).values(input).returning();
  return rows[0];
}

export async function markRoundClosed(
  tx: Transaction,
  roundId: string,
  closedAt: Date,
  reason: "manual" | "deadline",
) {
  await tx
    .update(pollRounds)
    .set({ status: "closed", closedAt, closureReason: reason })
    .where(eq(pollRounds.id, roundId));
}
