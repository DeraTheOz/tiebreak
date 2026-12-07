import "server-only";

import { z } from "zod";
import { getDatabase, type Database } from "@/lib/db";
import { configuredAppOrigin } from "@/lib/http/app-origin";
import { publicPollUrl } from "@/features/polls/utils/share-url";
import {
  queryDashboardPage,
  queryDashboardOptionCounts,
  queryDashboardStatusCounts,
} from "../repositories/dashboard.repository";

export const dashboardQuerySchema = z.strictObject({
  status: z.enum(["active", "closed", "all"]).default("all"),
  sort: z.enum(["recent", "deadline"]).default("recent"),
  q: z.string().max(100).default(""),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(500).optional(),
});

export class DashboardQueryError extends Error {}

/** Cursor fields are locators, never authority; the query always scopes by creator ID. */
export async function listCreatorPolls(
  actorId: string,
  rawQuery: unknown,
  database?: Database,
) {
  if (!z.uuid().safeParse(actorId).success) throw new DashboardQueryError();
  const parsed = dashboardQuerySchema.safeParse(rawQuery);
  if (!parsed.success) throw new DashboardQueryError();

  const { status, sort, q, limit } = parsed.data;
  let asOf = new Date().toISOString();
  let cursor: {
    createdAt: string;
    id: string;
    sortDeadline: string | null;
  } | null = null;

  if (parsed.data.cursor) {
    try {
      const decoded: unknown = JSON.parse(
        Buffer.from(parsed.data.cursor, "base64url").toString("utf8"),
      );
      const shape = z
        .strictObject({
          createdAt: z.iso.datetime(),
          id: z.uuid(),
          sortDeadline: z.iso.datetime().nullable(),
          asOf: z.iso.datetime(),
          actorId: z.uuid(),
          status: z.enum(["active", "closed", "all"]),
          sort: z.enum(["recent", "deadline"]),
          q: z.string(),
        })
        .safeParse(decoded);

      if (
        !shape.success ||
        shape.data.actorId !== actorId ||
        shape.data.status !== status ||
        shape.data.sort !== sort ||
        shape.data.q !== q
      )
        throw new DashboardQueryError();
      asOf = shape.data.asOf;
      cursor = {
        createdAt: shape.data.createdAt,
        id: shape.data.id,
        sortDeadline: shape.data.sortDeadline,
      };
    } catch {
      throw new DashboardQueryError();
    }
  }
  const executor = database ?? getDatabase();
  const rows = await queryDashboardPage(executor, {
    creatorId: actorId,
    status,
    sort,
    asOf,
    q,
    limit,
    cursor,
  });
  const rawCounts = await queryDashboardStatusCounts(executor, actorId);
  const counts = {
    all: Number(rawCounts.all_count),
    active: Number(rawCounts.active_count),
    closed: Number(rawCounts.closed_count),
  };

  if (
    !Object.values(counts).every(
      (count) => Number.isSafeInteger(count) && count >= 0,
    )
  )
    throw new Error("DASHBOARD_COUNT_OVERFLOW");

  const page = rows.slice(0, limit);
  const optionRows = await queryDashboardOptionCounts(
    executor,
    page.map((row) => row.round_id),
  );
  const optionCounts = new Map<
    string,
    { label: string; position: number; selectionCount: number }[]
  >();

  for (const option of optionRows) {
    const count = Number(option.selectionCount);
    if (!Number.isSafeInteger(count) || count < 0)
      throw new Error("DASHBOARD_COUNT_OVERFLOW");
    const list = optionCounts.get(option.roundId) ?? [];
    list.push({
      label: option.label,
      position: option.position,
      selectionCount: count,
    });
    optionCounts.set(option.roundId, list);
  }

  const origin = configuredAppOrigin();
  const items = page.map((row) => ({
    pollId: row.poll_id,
    slug: row.slug,
    publicUrl: publicPollUrl(origin, row.slug),
    question: row.question,
    createdAt: new Date(row.created_at).toISOString(),
    round: {
      number: row.round_number,
      status: row.round_status,
      deadlinePassed: row.deadline_passed,
      closesAt: row.closes_at ? new Date(row.closes_at).toISOString() : null,
      optionCount: Number(row.option_count),
      ballotCount: Number(row.ballot_count),
      pendingSuggestionCount: Number(row.pending_suggestions),
      optionResults: (optionCounts.get(row.round_id) ?? []).slice(0, 3),
      remainingOptions: Math.max(
        0,
        (optionCounts.get(row.round_id) ?? []).length - 3,
      ),
    },
  }));

  if (
    items.some(
      (item) =>
        ![
          item.round.optionCount,
          item.round.ballotCount,
          item.round.pendingSuggestionCount,
        ].every(Number.isSafeInteger),
    )
  )
    throw new Error("DASHBOARD_COUNT_OVERFLOW");

  const last = page.at(-1);
  const nextCursor =
    rows.length > limit && last
      ? Buffer.from(
          JSON.stringify({
            createdAt: new Date(last.created_at).toISOString(),
            id: last.poll_id,
            sortDeadline: last.sort_deadline
              ? new Date(last.sort_deadline).toISOString()
              : null,
            asOf,
            actorId,
            status,
            sort,
            q,
          }),
        ).toString("base64url")
      : null;

  return { items, nextCursor, counts };
}
