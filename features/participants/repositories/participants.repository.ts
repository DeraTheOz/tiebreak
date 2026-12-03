import "server-only";

import { and, eq } from "drizzle-orm";
import { participants, roundParticipants } from "@/lib/db/schema";
import type { DbExecutor } from "@/lib/db/transaction";

export async function findParticipant(
  executor: DbExecutor,
  pollId: string,
  credentialHash: Buffer,
) {
  const rows = await executor
    .select()
    .from(participants)
    .where(
      and(
        eq(participants.pollId, pollId),
        eq(participants.credentialHash, credentialHash),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function findRoundParticipant(
  executor: DbExecutor,
  roundId: string,
  participantId: string,
) {
  const rows = await executor
    .select()
    .from(roundParticipants)
    .where(
      and(
        eq(roundParticipants.roundId, roundId),
        eq(roundParticipants.participantId, participantId),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}
