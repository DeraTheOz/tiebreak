import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { eq } from "drizzle-orm";
import { IPv4WebSocket } from "@/tests/helpers/ipv4-websocket";
import * as schema from "@/lib/db/schema";
import { publishPoll } from "@/features/polls/services/publication.service";
import { getCurrentPublicPoll, initializeGuest, submitPublicBallot } from "@/features/voting/services/public-voting.service";
import { newGuestCredential } from "@/features/participants/utils/guest-credential";
import { newPollConfigurationDefaults } from "@/features/polls/schemas/configuration";

const testUrl = process.env.TEST_DATABASE_URL;
const isolated = process.env.TIEBREAK_ISOLATED_DB === "YES" && !!testUrl && testUrl !== process.env.DATABASE_URL;
const describeDatabase = isolated ? describe : describe.skip;
neonConfig.webSocketConstructor = IPv4WebSocket;

describeDatabase("M05 real PostgreSQL public voting", () => {
  const creatorId = crypto.randomUUID();
  const priorSecret = process.env.GUEST_CREDENTIAL_SECRET;
  let pool: Pool;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let pollId: string | undefined;
  let slug: string;
  let roundId: string;
  let optionIds: string[];

  beforeAll(async () => {
    pool = new Pool({ connectionString: testUrl, max: 3 });
    db = drizzle({ client: pool, schema });
    process.env.GUEST_CREDENTIAL_SECRET = "test-only-guest-secret-with-at-least-32-characters";
    const published = await publishPoll(creatorId, {
      question: "M05 isolated voting fixture",
      description: null,
      options: [{ label: "Red" }, { label: "Blue" }],
      config: {
        votingMode: newPollConfigurationDefaults.votingMode,
        maxSelections: newPollConfigurationDefaults.maxSelections,
        identityMode: newPollConfigurationDefaults.identityMode,
        resultsVisibility: newPollConfigurationDefaults.resultsVisibility,
        allowVoteChanges: newPollConfigurationDefaults.allowVoteChanges,
        allowSuggestions: newPollConfigurationDefaults.allowSuggestions,
      },
      deadline: { kind: "duration", seconds: 3600 },
    }, crypto.randomUUID(), db);
    pollId = published.pollId;
    slug = published.slug;
    roundId = published.roundId;
    const state = await getCurrentPublicPoll(slug, undefined, db);
    optionIds = state.round.options.map((item) => item.id);
  });

  afterAll(async () => {
    if (pollId) {
      const rounds = await db.select({ id: schema.pollRounds.id }).from(schema.pollRounds).where(eq(schema.pollRounds.pollId, pollId));
      for (const round of rounds) {
        await db.delete(schema.ballotSelections).where(eq(schema.ballotSelections.roundId, round.id));
        await db.delete(schema.ballots).where(eq(schema.ballots.roundId, round.id));
        await db.delete(schema.roundParticipants).where(eq(schema.roundParticipants.roundId, round.id));
        await db.delete(schema.roundOptions).where(eq(schema.roundOptions.roundId, round.id));
        await db.delete(schema.pollRounds).where(eq(schema.pollRounds.id, round.id));
      }
      await db.delete(schema.participants).where(eq(schema.participants.pollId, pollId));
      await db.delete(schema.mutationRequests).where(eq(schema.mutationRequests.creatorId, creatorId));
      await db.delete(schema.polls).where(eq(schema.polls.id, pollId));
    }
    await pool?.end();
    if (priorSecret === undefined) delete process.env.GUEST_CREDENTIAL_SECRET;
    else process.env.GUEST_CREDENTIAL_SECRET = priorSecret;
  });

  it("keeps hidden results private, recognizes a ballot, retries and replaces atomically", async () => {
    const visitor = await getCurrentPublicPoll(slug, undefined, db);
    expect(visitor.results).toEqual({ state: "locked" });
    expect(JSON.stringify(visitor)).not.toContain("ballotCount");
    const credential = newGuestCredential(process.env.GUEST_CREDENTIAL_SECRET!);
    await initializeGuest(slug, credential, db);
    const initial = await submitPublicBallot(slug, roundId, credential,
      { optionIds: [optionIds[0]], expectedRevision: null }, db);
    expect(initial.created).toBe(true);
    expect(initial.data.viewer.ballot).toEqual({ optionIds: [optionIds[0]], revision: 1 });
    expect(initial.data.results).toMatchObject({ state: "visible", ballotCount: 1 });

    const retry = await submitPublicBallot(slug, roundId, credential,
      { optionIds: [optionIds[0]], expectedRevision: null }, db);
    expect(retry.created).toBe(false);
    expect(retry.data.viewer.ballot?.revision).toBe(1);
    const changed = await submitPublicBallot(slug, roundId, credential,
      { optionIds: [optionIds[1]], expectedRevision: 1 }, db);
    expect(changed.data.viewer.ballot).toEqual({ optionIds: [optionIds[1]], revision: 2 });
    expect(changed.data.results).toMatchObject({ ballotCount: 1 });
    await expect(submitPublicBallot(slug, roundId, credential,
      { optionIds: [optionIds[0]], expectedRevision: 1 }, db))
      .rejects.toMatchObject({ code: "BALLOT_REVISION_CONFLICT" });
    const restored = await getCurrentPublicPoll(slug, credential, db);
    expect(restored.viewer.ballot).toEqual({ optionIds: [optionIds[1]], revision: 2 });
    expect((await getCurrentPublicPoll(slug, undefined, db)).results).toEqual({ state: "locked" });
  });
});
