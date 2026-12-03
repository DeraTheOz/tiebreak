import { spawnSync } from "node:child_process";

const target = process.env.TIEBREAK_DB_TARGET;
const url = process.env.DATABASE_MIGRATION_URL;

if (!url || !["development", "test"].includes(target)) {
  process.stderr.write(
    "Set DATABASE_MIGRATION_URL and TIEBREAK_DB_TARGET=development or test after verifying the target.\n",
  );
  process.exit(1);
}

const result = spawnSync("./node_modules/.bin/drizzle-kit", ["migrate"], {
  stdio: "inherit",
  env: process.env,
});
process.exit(result.status ?? 1);
