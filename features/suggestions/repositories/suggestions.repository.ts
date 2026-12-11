import "server-only";

import { and, desc, eq, sql } from "drizzle-orm";
import { roundParticipants, suggestions } from "@/lib/db/schema";
import type { DbExecutor } from "@/lib/db/transaction";

export async function findSuggestion(
  executor: DbExecutor,
  roundId: string,
  suggestionId: string,
) {
  const rows = await executor
    .select()
    .from(suggestions)
    .where(
      and(eq(suggestions.roundId, roundId), eq(suggestions.id, suggestionId)),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function countRoundSuggestions(
  executor: DbExecutor,
  roundId: string,
) {
  const rows = await executor
    .select({
      status: suggestions.status,
      count: sql<bigint>`count(*)::bigint`,
    })
    .from(suggestions)
    .where(eq(suggestions.roundId, roundId))
    .groupBy(suggestions.status);
  const counts = { pending: 0, approved: 0, declined: 0 };
  for (const row of rows) {
    const count = BigInt(row.count);
    if (count > BigInt(Number.MAX_SAFE_INTEGER))
      throw new RangeError("Suggestion count exceeds safe JSON range.");
    counts[row.status] = Number(count);
  }
  return counts;
}

export async function findSuggestionByPublicId(
  executor: DbExecutor,
  roundId: string,
  publicId: string,
) {
  const rows = await executor
    .select()
    .from(suggestions)
    .where(
      and(eq(suggestions.roundId, roundId), eq(suggestions.publicId, publicId)),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function findPendingLabel(
  executor: DbExecutor,
  roundId: string,
  normalizedLabel: string,
) {
  const rows = await executor
    .select({ id: suggestions.id })
    .from(suggestions)
    .where(
      and(
        eq(suggestions.roundId, roundId),
        eq(suggestions.normalizedLabel, normalizedLabel),
        eq(suggestions.status, "pending"),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function createSuggestion(
  executor: DbExecutor,
  input: {
    publicId: string;
    roundId: string;
    participantId: string;
    label: string;
    normalizedLabel: string;
  },
) {
  const rows = await executor
    .insert(suggestions)
    .values({ ...input, status: "pending" })
    .returning();
  return rows[0];
}

export async function listOwnSuggestions(
  executor: DbExecutor,
  roundId: string,
  participantId: string,
) {
  return executor
    .select({
      publicId: suggestions.publicId,
      label: suggestions.label,
      status: suggestions.status,
      createdAt: suggestions.createdAt,
      moderatedAt: suggestions.moderatedAt,
    })
    .from(suggestions)
    .where(
      and(
        eq(suggestions.roundId, roundId),
        eq(suggestions.participantId, participantId),
      ),
    )
    .orderBy(desc(suggestions.createdAt), desc(suggestions.id));
}

export async function listModerationSuggestions(
  executor: DbExecutor,
  roundId: string,
  status: "pending" | "approved" | "declined",
  limit: number,
  offset: number,
) {
  return executor
    .select({
      publicId: suggestions.publicId,
      label: suggestions.label,
      status: suggestions.status,
      createdAt: suggestions.createdAt,
      moderatedAt: suggestions.moderatedAt,
      displayName: roundParticipants.displayName,
      avatarSeed: roundParticipants.avatarSeed,
      avatarStyle: roundParticipants.avatarStyle,
    })
    .from(suggestions)
    .innerJoin(
      roundParticipants,
      and(
        eq(roundParticipants.roundId, suggestions.roundId),
        eq(roundParticipants.participantId, suggestions.participantId),
      ),
    )
    .where(
      and(eq(suggestions.roundId, roundId), eq(suggestions.status, status)),
    )
    .orderBy(desc(suggestions.createdAt), desc(suggestions.id))
    .limit(limit)
    .offset(offset);
}

export async function approveSuggestion(
  executor: DbExecutor,
  suggestionId: string,
  optionId: string,
  creatorId: string,
  checkedAt: Date,
) {
  await executor
    .update(suggestions)
    .set({
      status: "approved",
      approvedOptionId: optionId,
      moderatedBy: creatorId,
      moderatedAt: checkedAt,
    })
    .where(
      and(eq(suggestions.id, suggestionId), eq(suggestions.status, "pending")),
    );
}

export async function declineSuggestion(
  executor: DbExecutor,
  suggestionId: string,
  creatorId: string,
  checkedAt: Date,
) {
  await executor
    .update(suggestions)
    .set({ status: "declined", moderatedBy: creatorId, moderatedAt: checkedAt })
    .where(
      and(eq(suggestions.id, suggestionId), eq(suggestions.status, "pending")),
    );
}
