import "server-only";

import { getDatabase } from "./index";

export type Transaction = Parameters<
  Parameters<ReturnType<typeof getDatabase>["transaction"]>[0]
>[0];
export type DbExecutor = ReturnType<typeof getDatabase> | Transaction;

/** Pass one transaction handle through every repository in a multi-step write. */
export async function inTransaction<T>(
  work: (tx: Transaction) => Promise<T>,
  database = getDatabase(),
): Promise<T> {
  return database.transaction(work, { isolationLevel: "read committed" });
}
