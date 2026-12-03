import "server-only";

import type { Transaction } from "@/lib/db/transaction";
import { inPollTransaction } from "@/features/polls/services/poll-transaction";
import { findRound, markRoundClosed } from "../repositories/rounds.repository";
import {
  countRoundResults,
  findFinalOutcome,
  persistFinalOutcome,
} from "@/features/results/repositories/results.repository";
import { calculateOutcome } from "@/features/results/utils/calculate";

/** Persist deadline expiry before returning a rejected write; callers must not throw inside the transaction. */
export async function finalizeExpiredRound(
  tx: Transaction,
  pollId: string,
  roundId: string,
  checkedAt: Date,
) {
  const round = await findRound(tx, pollId, roundId);
  if (!round) return { state: "missing" as const };

  if (round.status === "closed") {
    const outcome = await findFinalOutcome(tx, roundId);
    if (!outcome) throw new Error("CLOSED_ROUND_MISSING_OUTCOME");
    return { state: "closed" as const, outcome };
  }

  if (!round.closesAt || checkedAt < round.closesAt)
    return { state: "active" as const };

  const counts = await countRoundResults(tx, roundId);
  if (counts.options.length < 2) throw new Error("ROUND_MISSING_OPTIONS");

  const outcome = calculateOutcome(counts.ballotCount, counts.options);
  if (outcome.selectionCount > counts.ballotCount * BigInt(round.maxSelections))
    throw new Error("INVALID_SELECTION_TOTAL");

  await persistFinalOutcome(tx, roundId, checkedAt, outcome, counts.options);
  await markRoundClosed(tx, roundId, round.closesAt, "deadline");

  return { state: "closed" as const, outcome };
}

export async function finalizeExpiredRoundForPoll(
  pollId: string,
  roundId: string,
) {
  return inPollTransaction(pollId, (tx, checkedAt) =>
    finalizeExpiredRound(tx, pollId, roundId, checkedAt),
  );
}
