import "server-only";

/** Local publication must use the explicitly isolated, migrated test database. */
export function publicationAllowedInThisEnvironment() {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.TIEBREAK_ISOLATED_DB === "YES" &&
    ["development", "test"].includes(process.env.TIEBREAK_DB_TARGET ?? "") &&
    !!process.env.TEST_DATABASE_URL &&
    process.env.DATABASE_URL === process.env.TEST_DATABASE_URL
  );
}
