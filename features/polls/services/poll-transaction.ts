import "server-only";

import { getDatabase } from "@/lib/db";
import { inTransaction, type Transaction } from "@/lib/db/transaction";
import {
  lockPoll,
  sampleDatabaseClock,
} from "../repositories/polls.repository";

/** Serialize every round-scoped write on the poll before reading state or time. */
export async function inPollTransaction<T>(
  pollId: string,
  work: (tx: Transaction, lockedAt: Date) => Promise<T>,
  database = getDatabase(),
) {
  return inTransaction(async (tx) => {
    if (!(await lockPoll(tx, pollId))) throw new Error("POLL_NOT_FOUND");
    return work(tx, await sampleDatabaseClock(tx));
  }, database);
}
