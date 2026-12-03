import "server-only";

import { and, eq } from "drizzle-orm";
import { suggestions } from "@/lib/db/schema";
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
