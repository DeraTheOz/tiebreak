import { defineConfig } from "drizzle-kit";

const url = process.env.DATABASE_MIGRATION_URL;

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: url ? { url } : undefined,
  strict: true,
  verbose: true,
});
