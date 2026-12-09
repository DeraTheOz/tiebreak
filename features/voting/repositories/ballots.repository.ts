import "server-only";

import { and, eq } from "drizzle-orm";
import { ballots, ballotSelections } from "@/lib/db/schema";
import type { DbExecutor } from "@/lib/db/transaction";

export async function findBallot(
  executor: DbExecutor,
  roundId: string,
  participantId: string,
) {
  const rows = await executor
    .select()
    .from(ballots)
    .where(
      and(
        eq(ballots.roundId, roundId),
        eq(ballots.participantId, participantId),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function listBallotSelections(
  executor: DbExecutor,
  roundId: string,
  ballotId: string,
) {
  return executor
    .select()
    .from(ballotSelections)
    .where(
      and(
        eq(ballotSelections.roundId, roundId),
        eq(ballotSelections.ballotId, ballotId),
      ),
    );
}

export async function createBallot(
  executor: DbExecutor,
  roundId: string,
  participantId: string,
  optionIds: readonly string[],
) {
  const [ballot] = await executor
    .insert(ballots)
    .values({ roundId, participantId })
    .returning();
  await executor.insert(ballotSelections).values(
    optionIds.map((optionId) => ({
      roundId,
      ballotId: ballot.id,
      optionId,
    })),
  );
  return ballot;
}

export async function replaceBallotSelections(
  executor: DbExecutor,
  ballotId: string,
  roundId: string,
  revision: number,
  optionIds: readonly string[],
  updatedAt: Date,
) {
  await executor
    .delete(ballotSelections)
    .where(
      and(
        eq(ballotSelections.roundId, roundId),
        eq(ballotSelections.ballotId, ballotId),
      ),
    );
  await executor.insert(ballotSelections).values(
    optionIds.map((optionId) => ({
      roundId,
      ballotId,
      optionId,
    })),
  );
  await executor
    .update(ballots)
    .set({ revision: revision + 1, updatedAt })
    .where(and(eq(ballots.id, ballotId), eq(ballots.roundId, roundId)));
}
