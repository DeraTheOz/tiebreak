import "server-only";

import { and, eq, isNull } from "drizzle-orm";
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

export async function createParticipant(
  executor: DbExecutor,
  pollId: string,
  credentialHash: Buffer,
) {
  const rows = await executor
    .insert(participants)
    .values({ pollId, credentialHash })
    .onConflictDoNothing({
      target: [participants.pollId, participants.credentialHash],
    })
    .returning({ id: participants.id });

  if (rows[0]) return rows[0];
  const existing = await findParticipant(executor, pollId, credentialHash);
  if (!existing) throw new Error("PARTICIPANT_INSERT_FAILED");

  return { id: existing.id };
}

export async function createRoundParticipant(
  executor: DbExecutor,
  input: {
    pollId: string;
    roundId: string;
    participantId: string;
    displayName: string | null;
    avatarSeed: string | null;
    avatarStyle: string | null;
  },
) {
  await executor
    .insert(roundParticipants)
    .values(input)
    .onConflictDoUpdate({
      target: [roundParticipants.roundId, roundParticipants.participantId],
      set: {
        displayName: input.displayName,
        avatarSeed: input.avatarSeed,
        avatarStyle: input.avatarStyle,
      },
      setWhere: and(
        eq(roundParticipants.roundId, input.roundId),
        eq(roundParticipants.participantId, input.participantId),
        // A suggestion-only identity may be completed by its first ballot.
        isNull(roundParticipants.displayName),
      ),
    });
}
