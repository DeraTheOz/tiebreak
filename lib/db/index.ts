import "server-only";

import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import WebSocket from "ws";
import * as schema from "./schema";

neonConfig.webSocketConstructor = WebSocket;

let database: ReturnType<typeof makeDatabase> | undefined;

function makeDatabase() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString || !/^postgres(ql)?:\/\//.test(connectionString)) {
    throw new Error("DATABASE_URL must be a PostgreSQL connection URL.");
  }

  const pool = new Pool({ connectionString, max: 5 });
  return drizzle({ client: pool, schema });
}

/** Lazily create one pool per server process; tests inject their own isolated executor. */
export function getDatabase() {
  database ??= makeDatabase();
  return database;
}

export type Database = ReturnType<typeof getDatabase>;
