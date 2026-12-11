import "server-only";

import { z } from "zod";
import { getDatabase, type Database } from "@/lib/db";
import { findOwnedPoll } from "../repositories/polls.repository";
import { inPollTransaction } from "./poll-transaction";
import {
  findLatestRound,
  findRoundByPublicId,
  listRoundOptions,
} from "@/features/rounds/repositories/rounds.repository";
import { finalizeExpiredRound } from "@/features/rounds/services/finalize-round";
import {
  countRoundResults,
  findFinalOutcome,
  listFinalOptionResults,
} from "@/features/results/repositories/results.repository";
import {
  calculateOutcome,
  checkedCount,
} from "@/features/results/utils/calculate";
import { countRoundSuggestions } from "@/features/suggestions/repositories/suggestions.repository";

/** Return only the owner-authorized current round, with counts from the same locked snapshot. */
export async function getPollManagement(
  creatorId: string,
  pollId: string,
  publicRoundId?: string,
  database: Database = getDatabase(),
) {
  if (
    !z.uuid().safeParse(creatorId).success ||
    !z.uuid().safeParse(pollId).success
  )
    return null;
  if (publicRoundId && !/^[A-Za-z0-9_-]{24}$/.test(publicRoundId)) return null;
  const poll = await findOwnedPoll(database, pollId, creatorId);
  if (!poll) return null;

  return inPollTransaction(
    poll.id,
    async (tx, checkedAt) => {
      let round = await findLatestRound(tx, poll.id);
      if (!round) throw new Error("PUBLISHED_POLL_MISSING_ROUND");
      await finalizeExpiredRound(tx, poll.id, round.id, checkedAt);
      round = publicRoundId
        ? await findRoundByPublicId(tx, poll.id, publicRoundId)
        : await findLatestRound(tx, poll.id);
      if (!round) return null;

      const options = await listRoundOptions(tx, round.id);
      const counts =
        round.status === "closed"
          ? await (async () => {
              const outcome = await findFinalOutcome(tx, round.id);
              if (!outcome) throw new Error("CLOSED_ROUND_MISSING_OUTCOME");
              const finalOptions = await listFinalOptionResults(tx, round.id);
              return {
                ballotCount: BigInt(outcome.ballotCount),
                options: finalOptions.map((item) => ({
                  id: item.optionId,
                  selectionCount: BigInt(item.selectionCount),
                })),
              };
            })()
          : await countRoundResults(tx, round.id);
      const result = calculateOutcome(counts.ballotCount, counts.options);
      const byId = new Map(
        counts.options.map((item) => [item.id, item.selectionCount]),
      );
      const suggestions = await countRoundSuggestions(tx, round.id);

      return {
        pollId: poll.id,
        slug: poll.slug,
        question: poll.question,
        round: {
          id: round.publicId,
          number: round.roundNumber,
          kind: round.kind,
          status: round.status,
          description: round.description,
          openedAt: round.openedAt.toISOString(),
          closesAt: round.closesAt?.toISOString() ?? null,
          closedAt: round.closedAt?.toISOString() ?? null,
          config: {
            votingMode: round.votingMode,
            maxSelections: round.maxSelections,
            identityMode: round.identityMode,
            resultsVisibility: round.resultsVisibility,
            allowVoteChanges: round.allowVoteChanges,
            allowSuggestions: round.allowSuggestions,
          },
          options: options.map((option) => ({
            id: option.publicId,
            label: option.label,
            position: option.position,
            selectionCount: checkedCount(byId.get(option.id) ?? 0n),
            leader: result.leaders.includes(option.id),
          })),
        },
        results: {
          ballotCount: checkedCount(result.ballotCount),
          selectionCount: checkedCount(result.selectionCount),
          outcome: round.status === "closed" ? result.kind : null,
          tied: result.leaders.length > 1,
        },
        suggestions,
        serverTime: checkedAt.toISOString(),
      };
    },
    database,
  );
}
