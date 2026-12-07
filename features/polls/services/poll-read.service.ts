import "server-only";

import { z } from "zod";
import { getDatabase, type Database } from "@/lib/db";
import { findOwnedPoll } from "../repositories/polls.repository";
import {
  findLatestRound,
  listRoundOptions,
} from "@/features/rounds/repositories/rounds.repository";

/** Never reveal a private poll unless the canonical managed creator owns it. */
export async function getOwnedPollSummary(
  actorId: string,
  pollId: string,
  database?: Database,
) {
  if (
    !z.uuid().safeParse(actorId).success ||
    !z.uuid().safeParse(pollId).success
  )
    return null;

  const executor = database ?? getDatabase();
  const poll = await findOwnedPoll(executor, pollId, actorId);

  if (!poll) return null;

  const round = await findLatestRound(executor, pollId);
  if (!round) throw new Error("PUBLISHED_POLL_MISSING_ROUND");

  const options = await listRoundOptions(executor, round.id);

  return {
    pollId: poll.id,
    slug: poll.slug,
    question: poll.question,
    round: {
      number: round.roundNumber,
      status: round.status,
      description: round.description,
      openedAt: round.openedAt.toISOString(),
      closesAt: round.closesAt?.toISOString() ?? null,
      optionCount: options.length,
      votingMode: round.votingMode,
      maxSelections: round.maxSelections,
      identityMode: round.identityMode,
      resultsVisibility: round.resultsVisibility,
      allowVoteChanges: round.allowVoteChanges,
      allowSuggestions: round.allowSuggestions,
    },
  };
}
