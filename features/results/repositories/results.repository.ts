import "server-only";

import { eq, sql } from "drizzle-orm";
import {
  ballotSelections,
  ballots,
  roundOptionResults,
  roundOptions,
  roundOutcomes,
} from "@/lib/db/schema";
import type { DbExecutor, Transaction } from "@/lib/db/transaction";

export async function findFinalOutcome(executor: DbExecutor, roundId: string) {
  const rows = await executor
    .select()
    .from(roundOutcomes)
    .where(eq(roundOutcomes.roundId, roundId))
    .limit(1);
  return rows[0] ?? null;
}

export async function listFinalOptionResults(
  executor: DbExecutor,
  roundId: string,
) {
  return executor
    .select()
    .from(roundOptionResults)
    .where(eq(roundOptionResults.roundId, roundId));
}

/** Ballots and selections are counted separately to avoid inflating participant totals. */
export async function countRoundResults(tx: Transaction, roundId: string) {
  const ballotRows = await tx
    .select({ count: sql<bigint>`count(*)::bigint` })
    .from(ballots)
    .where(eq(ballots.roundId, roundId));
  const optionRows = await tx
    .select({
      id: roundOptions.id,
      count: sql<bigint>`count(${ballotSelections.optionId})::bigint`,
    })
    .from(roundOptions)
    .leftJoin(ballotSelections, eq(roundOptions.id, ballotSelections.optionId))
    .where(eq(roundOptions.roundId, roundId))
    .groupBy(roundOptions.id, roundOptions.position)
    .orderBy(roundOptions.position);
  return {
    ballotCount: BigInt(ballotRows[0].count),
    options: optionRows.map((row) => ({
      id: row.id,
      selectionCount: BigInt(row.count),
    })),
  };
}

export async function persistFinalOutcome(
  tx: Transaction,
  roundId: string,
  finalizedAt: Date,
  outcome: {
    kind: "winner" | "tie" | "no_votes";
    ballotCount: bigint;
    selectionCount: bigint;
  },
  options: readonly { id: string; selectionCount: bigint }[],
) {
  await tx
    .insert(roundOutcomes)
    .values({
      roundId,
      ballotCount: outcome.ballotCount,
      selectionCount: outcome.selectionCount,
      outcomeKind: outcome.kind,
      finalizedAt,
    });
  if (options.length)
    await tx
      .insert(roundOptionResults)
      .values(
        options.map((option) => ({
          roundId,
          optionId: option.id,
          selectionCount: option.selectionCount,
        })),
      );
}
