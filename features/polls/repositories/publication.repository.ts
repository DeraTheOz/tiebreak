import "server-only";

import { and, eq } from "drizzle-orm";
import { polls, pollRounds, roundOptions } from "@/lib/db/schema";
import type { DbExecutor, Transaction } from "@/lib/db/transaction";
import type { CreatePollInput } from "../schemas/publication";
import { cleanOptionLabel, normalizeOptionLabel } from "../utils/options";

export async function insertPublication(
  tx: Transaction,
  input: {
    pollId: string;
    roundId: string;
    creatorId: string;
    slug: string;
    roundPublicId: string;
    optionPublicIds: string[];
    payload: CreatePollInput;
    openedAt: Date;
    closesAt: Date | null;
  },
) {
  await tx.insert(polls).values({
    id: input.pollId,
    creatorId: input.creatorId,
    slug: input.slug,
    question: input.payload.question,
    createdAt: input.openedAt,
    updatedAt: input.openedAt,
  });
  await tx.insert(pollRounds).values({
    id: input.roundId,
    pollId: input.pollId,
    publicId: input.roundPublicId,
    roundNumber: 1,
    kind: "original",
    status: "active",
    description: input.payload.description,
    ...input.payload.config,
    openedAt: input.openedAt,
    closesAt: input.closesAt,
  });
  await tx.insert(roundOptions).values(
    input.payload.options.map((option, index) => ({
      roundId: input.roundId,
      publicId: input.optionPublicIds[index],
      label: cleanOptionLabel(option.label),
      normalizedLabel: normalizeOptionLabel(option.label),
      position: index + 1,
      createdAt: input.openedAt,
    })),
  );
}

export async function findPublicationReference(
  executor: DbExecutor,
  creatorId: string,
  pollId: string,
  roundId: string,
) {
  const rows = await executor
    .select({
      pollId: polls.id,
      slug: polls.slug,
      question: polls.question,
      roundId: pollRounds.id,
      roundPublicId: pollRounds.publicId,
      roundNumber: pollRounds.roundNumber,
      status: pollRounds.status,
      openedAt: pollRounds.openedAt,
      closesAt: pollRounds.closesAt,
      description: pollRounds.description,
      votingMode: pollRounds.votingMode,
      maxSelections: pollRounds.maxSelections,
      identityMode: pollRounds.identityMode,
      resultsVisibility: pollRounds.resultsVisibility,
      allowVoteChanges: pollRounds.allowVoteChanges,
      allowSuggestions: pollRounds.allowSuggestions,
    })
    .from(polls)
    .innerJoin(pollRounds, eq(pollRounds.pollId, polls.id))
    .where(
      and(
        eq(polls.creatorId, creatorId),
        eq(polls.id, pollId),
        eq(pollRounds.id, roundId),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}
