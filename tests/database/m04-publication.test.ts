import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { eq } from "drizzle-orm";
import { IPv4WebSocket } from "@/tests/helpers/ipv4-websocket";
import * as schema from "@/lib/db/schema";
import { publishPoll, PublicationError } from "@/features/polls/services/publication.service";
import { listCreatorPolls } from "@/features/dashboard/services/dashboard.service";
import { getOwnedPollSummary } from "@/features/polls/services/poll-read.service";
import { getPollManagement } from "@/features/polls/services/poll-management.service";
import { getPublicPollPreview } from "@/features/polls/services/public-poll-preview.service";
import { newPollConfigurationDefaults } from "@/features/polls/schemas/configuration";

const testUrl = process.env.TEST_DATABASE_URL;
const isolated = process.env.TIEBREAK_ISOLATED_DB === "YES" && !!testUrl && testUrl !== process.env.DATABASE_URL;
const describeDatabase = isolated ? describe : describe.skip;

neonConfig.webSocketConstructor = IPv4WebSocket;

describeDatabase("M04 real PostgreSQL publication", () => {
  const creatorId = crypto.randomUUID();
  const otherCreatorId = crypto.randomUUID();
  const key = crypto.randomUUID();
  const previousOrigin = process.env.APP_ORIGIN;
  const payload = {
    question: "Where should our group meet?",
    description: "Pick a place",
    options: [{ label: " Café " }, { label: "Park" }],
    config: {
      votingMode: newPollConfigurationDefaults.votingMode,
      maxSelections: newPollConfigurationDefaults.maxSelections,
      identityMode: newPollConfigurationDefaults.identityMode,
      resultsVisibility: newPollConfigurationDefaults.resultsVisibility,
      allowVoteChanges: newPollConfigurationDefaults.allowVoteChanges,
      allowSuggestions: newPollConfigurationDefaults.allowSuggestions,
    },
    deadline: { kind: "duration" as const, seconds: 3600 as const },
  };
  let pool: Pool;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let pollId: string | undefined;

  beforeAll(() => {
    pool = new Pool({ connectionString: testUrl, max: 3 });
    db = drizzle({ client: pool, schema });
    process.env.APP_ORIGIN = "https://tiebreak.example";
  });

  afterAll(async () => {
    if (pollId) {
      const rounds = await db.select({ id: schema.pollRounds.id }).from(schema.pollRounds).where(eq(schema.pollRounds.pollId, pollId));
      for (const round of rounds) {
        await db.delete(schema.roundOptions).where(eq(schema.roundOptions.roundId, round.id));
        await db.delete(schema.pollRounds).where(eq(schema.pollRounds.id, round.id));
      }
      await db.delete(schema.mutationRequests).where(eq(schema.mutationRequests.creatorId, creatorId));
      await db.delete(schema.polls).where(eq(schema.polls.id, pollId));
    }
    await pool?.end();
    if (previousOrigin === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = previousOrigin;
  });

  it("publishes atomically, replays a retry, and scopes dashboard rows", async () => {
    const first = await publishPoll(creatorId, payload, key, db);
    pollId = first.pollId;
    expect(first.roundNumber).toBe(1);
    expect(new Date(first.closesAt!).getTime() - new Date(first.openedAt).getTime()).toBe(3_600_000);
    expect(await publishPoll(creatorId, payload, key, db)).toEqual(first);
    await expect(publishPoll(creatorId, { ...payload, question: "Changed?" }, key, db))
      .rejects.toMatchObject<Partial<PublicationError>>({ code: "IDEMPOTENCY_CONFLICT", status: 409 });

    const rounds = await db.select().from(schema.pollRounds).where(eq(schema.pollRounds.pollId, first.pollId));
    const options = await db.select().from(schema.roundOptions).where(eq(schema.roundOptions.roundId, rounds[0].id));
    expect(rounds).toHaveLength(1);
    expect(options.map((option) => option.label)).toEqual(["Café", "Park"]);

    const ownerPage = await listCreatorPolls(creatorId, { status: "active", sort: "recent", q: "group" }, db);
    expect(ownerPage.items).toHaveLength(1);
    expect(ownerPage.counts).toMatchObject({ active: 1, all: 1, closed: 0 });
    expect(ownerPage.items[0]).toMatchObject({ pollId: first.pollId, round: { ballotCount: 0, optionCount: 2 } });
    const deadlinePage = await listCreatorPolls(creatorId, { status: "active", sort: "deadline" }, db);
    expect(deadlinePage.items.map((poll) => poll.pollId)).toEqual([first.pollId]);
    const otherPage = await listCreatorPolls(otherCreatorId, {}, db);
    expect(otherPage.items).toHaveLength(0);
    expect(otherPage.counts.all).toBe(0);
    expect(await getOwnedPollSummary(otherCreatorId, first.pollId, db)).toBeNull();
    expect(await getOwnedPollSummary(creatorId, first.pollId, db)).toMatchObject({ pollId: first.pollId, round: { optionCount: 2 } });
    expect(await getPollManagement(otherCreatorId, first.pollId, undefined, db)).toBeNull();
    expect(await getPollManagement(creatorId, first.pollId, undefined, db)).toMatchObject({
      pollId: first.pollId,
      round: { id: first.roundId, status: "active", options: [{ label: "Café", selectionCount: 0 }, { label: "Park", selectionCount: 0 }] },
      results: { ballotCount: 0, selectionCount: 0, outcome: null },
      suggestions: { pending: 0, approved: 0, declined: 0 },
    });
    expect(await getPollManagement(creatorId, first.pollId, "invalid", db)).toBeNull();
    expect(await getPublicPollPreview(first.slug, db)).toMatchObject({ question: payload.question, options: [{ label: "Café" }, { label: "Park" }] });
  });
});
