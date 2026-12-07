import "server-only";

import { eq, inArray, sql } from "drizzle-orm";
import { ballotSelections, roundOptions } from "@/lib/db/schema";
import type { DbExecutor } from "@/lib/db/transaction";

export type DashboardRow = {
  poll_id: string;
  slug: string;
  question: string;
  created_at: string;
  round_id: string;
  round_number: number;
  round_status: "active" | "closed";
  deadline_passed: boolean;
  closes_at: string | null;
  sort_deadline: string | null;
  ballot_count: string;
  pending_suggestions: string;
  option_count: string;
};

/** Page the owner's polls first, then aggregate only those current rounds in one query. */
export async function queryDashboardPage(
  executor: DbExecutor,
  input: {
    creatorId: string;
    status: "active" | "closed" | "all";
    sort: "recent" | "deadline";
    asOf: string;
    q: string;
    limit: number;
    cursor: {
      createdAt: string;
      id: string;
      sortDeadline: string | null;
    } | null;
  },
) {
  const sortDeadline = sql`CASE WHEN r.status = 'active' AND r.closes_at > ${input.asOf}::timestamptz THEN r.closes_at ELSE NULL END`;
  const deadlineCursor = input.cursor?.sortDeadline
    ? sql`AND (${sortDeadline} IS NULL OR ${sortDeadline} > ${input.cursor.sortDeadline}::timestamptz OR (${sortDeadline} = ${input.cursor.sortDeadline}::timestamptz AND p.id < ${input.cursor.id}::uuid))`
    : input.cursor
      ? sql`AND ${sortDeadline} IS NULL AND p.id < ${input.cursor.id}::uuid`
      : sql``;
  const result = await executor.execute<DashboardRow>(sql`
    WITH current_round AS (
      SELECT DISTINCT ON (poll_id) id, poll_id, round_number, status, closes_at
      FROM poll_rounds ORDER BY poll_id, round_number DESC
    ), page AS (
      SELECT p.id, p.slug, p.question, p.created_at, r.id AS round_id,
        r.round_number, r.status AS round_status, r.closes_at,
        ${sortDeadline} AS sort_deadline,
        (r.status = 'active' AND r.closes_at IS NOT NULL AND r.closes_at <= clock_timestamp()) AS deadline_passed
      FROM polls p JOIN current_round r ON r.poll_id = p.id
      WHERE p.creator_id = ${input.creatorId}::uuid
        ${input.status === "all" ? sql`` : sql`AND r.status = ${input.status}`}
        AND (${input.q} = '' OR position(lower(${input.q}) in lower(p.question)) > 0)
        ${input.sort === "recent" ? (input.cursor ? sql`AND (p.created_at, p.id) < (${input.cursor.createdAt}::timestamptz, ${input.cursor.id}::uuid)` : sql``) : deadlineCursor}
      ORDER BY ${input.sort === "recent" ? sql`p.created_at DESC, p.id DESC` : sql`sort_deadline ASC NULLS LAST, p.id DESC`} LIMIT ${input.limit + 1}
    )
    SELECT page.id AS poll_id, page.slug, page.question, page.created_at::text,
      page.round_id, page.round_number, page.round_status, page.deadline_passed,
      page.closes_at::text, page.sort_deadline::text,
      (SELECT count(*) FROM ballots b WHERE b.round_id = page.round_id)::text AS ballot_count,
      (SELECT count(*) FROM suggestions s WHERE s.round_id = page.round_id AND s.status = 'pending')::text AS pending_suggestions,
      (SELECT count(*) FROM round_options o WHERE o.round_id = page.round_id)::text AS option_count
    FROM page ORDER BY ${input.sort === "recent" ? sql`page.created_at DESC, page.id DESC` : sql`page.sort_deadline ASC NULLS LAST, page.id DESC`}
  `);

  return result.rows;
}

export async function queryDashboardOptionCounts(
  executor: DbExecutor,
  roundIds: string[],
) {
  if (roundIds.length === 0) return [];
  return executor
    .select({
      roundId: roundOptions.roundId,
      label: roundOptions.label,
      position: roundOptions.position,
      selectionCount: sql<string>`count(${ballotSelections.optionId})::text`,
    })
    .from(roundOptions)
    .leftJoin(ballotSelections, eq(ballotSelections.optionId, roundOptions.id))
    .where(inArray(roundOptions.roundId, roundIds))
    .groupBy(
      roundOptions.roundId,
      roundOptions.id,
      roundOptions.label,
      roundOptions.position,
    )
    .orderBy(roundOptions.roundId, roundOptions.position);
}

/** Counts include the owner's whole collection, independent of search and pagination. */
export async function queryDashboardStatusCounts(
  executor: DbExecutor,
  creatorId: string,
) {
  const result = await executor.execute<{
    all_count: string;
    active_count: string;
    closed_count: string;
  }>(sql`
    WITH current_round AS (
      SELECT DISTINCT ON (poll_id) poll_id, status
      FROM poll_rounds ORDER BY poll_id, round_number DESC
    )
    SELECT count(*)::text AS all_count,
      count(*) FILTER (WHERE r.status = 'active')::text AS active_count,
      count(*) FILTER (WHERE r.status = 'closed')::text AS closed_count
    FROM polls p JOIN current_round r ON r.poll_id = p.id
    WHERE p.creator_id = ${creatorId}::uuid
  `);
  return result.rows[0];
}
