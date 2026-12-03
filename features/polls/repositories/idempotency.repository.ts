import "server-only";

import { and, eq } from "drizzle-orm";
import { mutationRequests } from "@/lib/db/schema";
import type { Transaction } from "@/lib/db/transaction";

type Operation = "publish" | "reopen" | "runoff";

export async function findMutationRequest(
  tx: Transaction,
  creatorId: string,
  operation: Operation,
  key: string,
) {
  const rows = await tx
    .select()
    .from(mutationRequests)
    .where(
      and(
        eq(mutationRequests.creatorId, creatorId),
        eq(mutationRequests.operation, operation),
        eq(mutationRequests.key, key),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

/** Call only in the same transaction as the domain mutation it identifies. */
export async function recordMutationRequest(
  tx: Transaction,
  input: {
    creatorId: string;
    operation: Operation;
    key: string;
    requestHash: Buffer;
    pollId: string;
    roundId: string;
  },
) {
  await tx
    .insert(mutationRequests)
    .values({
      creatorId: input.creatorId,
      operation: input.operation,
      key: input.key,
      requestHash: input.requestHash,
      responseReference: { pollId: input.pollId, roundId: input.roundId },
    });
}
