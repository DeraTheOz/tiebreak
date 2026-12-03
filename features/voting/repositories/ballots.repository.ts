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
