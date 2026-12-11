import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { neon, neonConfig } from "@neondatabase/serverless";
import { Agent, fetch as undiciFetch, setGlobalDispatcher } from "undici";

const ipv4Agent = new Agent({ connect: { family: 4 } });
setGlobalDispatcher(ipv4Agent);
neonConfig.fetchFunction = (url: string, init: { method?: string; headers?: Record<string, string>; body?: string }) =>
  undiciFetch(url, { ...init, dispatcher: ipv4Agent });

const baseURL = "http://localhost:3212";
const creatorId = process.env.M06_CREATOR_ID;
const testUrl = process.env.DATABASE_TEST_URL;

/** Retry the public error state when a remote read is temporarily unavailable. */
async function expectPublic(page: Page, target: Locator) {
  const unavailable = page.getByRole("heading", { name: "Could not load this poll" });
  for (let attempt = 0; attempt < 4; attempt++) {
    await expect.poll(async () => {
      if (await target.isVisible()) return "ready";
      if (await unavailable.isVisible()) return "retry";
      return "pending";
    }, { timeout: 60_000 }).not.toBe("pending");
    if (await target.isVisible()) return;
    await page.getByRole("button", { name: "Try again" }).click();
  }
  await expect(target).toBeVisible();
}

/** Retry a fail-closed limiter timeout while keeping the submitted label unchanged. */
async function submitSuggestionInPage(page: Page, label: string) {
  const row = page.getByRole("listitem").filter({ has: page.getByText(label, { exact: true }) });
  await page.getByLabel("Your suggestion").fill(label);
  for (let attempt = 0; attempt < 4; attempt++) {
    const [response] = await Promise.all([
      page.waitForResponse((item) => item.request().method() === "POST" && /\/suggestions$/.test(new URL(item.url()).pathname), { timeout: 60_000 }),
      page.getByRole("button", { name: "Send suggestion" }).click(),
    ]);
    if (response.status() === 201) {
      await expect(row.getByText("Pending review")).toBeVisible({ timeout: 60_000 });
      return;
    }
    expect(response.status()).toBe(503);
    await expect(page.getByRole("button", { name: "Send suggestion" })).toBeEnabled();
  }
  await expect(row.getByText("Pending review")).toBeVisible();
}

/** A limiter timeout occurs before ballot persistence, so the same selection can be retried. */
async function submitVoteInPage(page: Page) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const [response] = await Promise.all([
      page.waitForResponse((item) => item.request().method() === "PUT" && /\/ballot$/.test(new URL(item.url()).pathname), { timeout: 60_000 }),
      page.getByRole("button", { name: "Submit vote" }).click(),
    ]);
    if (response.status() === 200 || response.status() === 201) {
      await expect(page.getByRole("heading", { name: "Vote recorded!" })).toBeVisible({ timeout: 90_000 });
      return;
    }
    const body = await response.json();
    expect({ status: response.status(), message: body.error?.message }).toEqual({ status: 503, message: "This poll is temporarily unavailable." });
    await expect(page.getByRole("button", { name: "Submit vote" })).toBeEnabled();
  }
  throw new Error("The ballot limiter remained unavailable after four attempts.");
}

/** Remove only this run's poll, including any participant and moderation records. */
async function removePoll(pollId: string) {
  if (!testUrl || testUrl === process.env.DATABASE_URL || !creatorId)
    throw new Error("Isolated test database configuration is missing.");
  const sql = neon(testUrl);
  const rounds = await sql`select id from poll_rounds where poll_id = ${pollId}`;
  for (const round of rounds) {
    const roundId = String(round.id);
    await sql`delete from ballot_selections where round_id = ${roundId}`;
    await sql`delete from ballots where round_id = ${roundId}`;
    await sql`delete from suggestions where round_id = ${roundId}`;
    await sql`delete from round_participants where round_id = ${roundId}`;
    await sql`delete from round_option_results where round_id = ${roundId}`;
    await sql`delete from round_outcomes where round_id = ${roundId}`;
    await sql`delete from round_options where round_id = ${roundId}`;
    await sql`delete from poll_rounds where id = ${roundId}`;
  }
  await sql`delete from participants where poll_id = ${pollId}`;
  await sql`delete from mutation_requests where creator_id = ${creatorId}`;
  await sql`delete from polls where id = ${pollId}`;
}

/** Publish through the authenticated route with a stable key across transient retries. */
async function publishAcceptancePoll(request: APIRequestContext, options: string[], allowVoteChanges: boolean, allowSuggestions: boolean) {
  const key = randomUUID();
  const publicationRequest = {
    headers: { Origin: baseURL, "Idempotency-Key": key },
    data: {
      question: `M06 browser acceptance ${randomUUID()}`, description: null,
      options: options.map((label) => ({ label })),
      config: { votingMode: "single", maxSelections: 1, identityMode: "anonymous", resultsVisibility: "always", allowVoteChanges, allowSuggestions },
      deadline: { kind: "duration", seconds: 3600 },
    },
    timeout: 60_000,
  };
  let response = await request.post("/api/v1/polls", publicationRequest);
  for (let attempt = 0; attempt < 3 && response.status() === 503; attempt++)
    response = await request.post("/api/v1/polls", publicationRequest);
  const body = await response.json();
  expect(response.status(), JSON.stringify(body.error ?? {})).toBe(201);
  return { pollId: body.data.pollId as string, slug: body.data.slug as string };
}

test("creator and participant complete live suggestion approval and decline", async ({ browser }) => {
  if (!creatorId || !testUrl || testUrl === process.env.DATABASE_URL)
    throw new Error("The live journey requires a distinct isolated test branch.");
  let pollId: string | undefined;
  const creator = await browser.newContext();
  const participant = await browser.newContext({ viewport: { width: 375, height: 812 } });
  try {
    await creator.addCookies([{ name: "__Secure-neon-auth.session_token", value: "fixture-m06", domain: "localhost", path: "/", secure: true, httpOnly: true, sameSite: "Lax" }]);
    const publicationKey = randomUUID();
    const publicationRequest = {
      headers: { Origin: baseURL, "Idempotency-Key": publicationKey },
      data: {
        question: "M06 live Chrome journey", description: "Creator and participant contexts",
        options: [{ label: "Red" }, { label: "Blue" }],
        config: { votingMode: "single", maxSelections: 1, identityMode: "anonymous", resultsVisibility: "always", allowVoteChanges: true, allowSuggestions: true },
        deadline: { kind: "duration", seconds: 3600 },
      },
      timeout: 60_000,
    };
    let published = await creator.request.post("/api/v1/polls", publicationRequest);
    for (let attempt = 0; attempt < 3 && published.status() === 503; attempt++)
      published = await creator.request.post("/api/v1/polls", publicationRequest);
    const publication = await published.json();
    expect(published.status(), JSON.stringify(publication.error ?? {})).toBe(201);
    pollId = publication.data.pollId;
    const slug: string = publication.data.slug;
    const creatorPage = await creator.newPage();
    const participantPage = await participant.newPage();

    await creatorPage.goto("/dashboard", { waitUntil: "commit" });
    const pollCard = creatorPage.getByRole("article").filter({ hasText: "M06 live Chrome journey" });
    await expect(pollCard).toBeVisible({ timeout: 90_000 });
    await pollCard.getByRole("link", { name: "Manage poll" }).click();
    await expect(creatorPage.getByRole("heading", { name: "M06 live Chrome journey" })).toBeVisible();
    await expect(creatorPage.getByText("0 ballots · 0 selections")).toBeVisible();
    await creatorPage.goto("about:blank");

    await participantPage.goto(`/p/${slug}`, { waitUntil: "commit" });
    await expectPublic(participantPage, participantPage.getByLabel("Your suggestion"));
    await submitSuggestionInPage(participantPage, "Green");
    await participantPage.reload();
    await expectPublic(participantPage, participantPage.getByText("Pending review"));
    await creatorPage.goto(`/dashboard/polls/${pollId}/suggestions`, { waitUntil: "commit" });
    await expect(creatorPage.getByText("Green", { exact: true })).toBeVisible({ timeout: 90_000 });
    await creatorPage.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(creatorPage.getByRole("button", { name: /approved/i })).toContainText("approved (1)");
    await creatorPage.goto("about:blank");
    await expect(participantPage.getByRole("radio", { name: "Green" })).toBeVisible({ timeout: 90_000 });
    await expect(participantPage.getByText("Approved")).toBeVisible();
    await participantPage.getByText("Green", { exact: true }).first().click();
    await submitVoteInPage(participantPage);

    await creatorPage.goto(`/dashboard/polls/${pollId}`, { waitUntil: "commit" });
    await expect(creatorPage.getByText("1 ballot · 1 selections")).toBeVisible();
    await creatorPage.goto("about:blank");

    await submitSuggestionInPage(participantPage, "Yellow");
    await creatorPage.goto(`/dashboard/polls/${pollId}/suggestions`, { waitUntil: "commit" });
    await expect(creatorPage.getByText("Yellow", { exact: true })).toBeVisible();
    const declinedCount = creatorPage.getByRole("button", { name: /declined \(1\)/i });
    const decline = creatorPage.locator('section[aria-label="pending suggestions"]').getByRole("button", { name: "Decline", exact: true });
    for (let attempt = 0; attempt < 4; attempt++) {
      await decline.click();
      await expect.poll(async () => {
        if (await declinedCount.isVisible()) return "confirmed";
        if (await creatorPage.getByRole("alert").filter({ hasText: "Decline could not be confirmed" }).isVisible()) return "retry";
        return "pending";
      }, { timeout: 90_000 }).not.toBe("pending");
      if (await declinedCount.isVisible()) break;
    }
    await expect(declinedCount).toBeVisible();
    await creatorPage.goto("about:blank");
    await expect(participantPage.getByText("Declined")).toBeVisible({ timeout: 90_000 });
    await expect(participantPage.getByRole("radio", { name: "Yellow" })).toHaveCount(0);
  } finally {
    await creator.close();
    await participant.close();
    if (pollId) await removePoll(pollId);
  }
});

test("live fairness, capacity, disabled, closed, returning, and mobile moderation", async ({ browser }) => {
  if (!creatorId || !testUrl || testUrl === process.env.DATABASE_URL)
    throw new Error("The live journey requires a distinct isolated test branch.");
  const pollIds: string[] = [];
  const creator = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const voter = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const secondVoter = await browser.newContext({ viewport: { width: 375, height: 812 } });
  try {
    await creator.addCookies([{ name: "__Secure-neon-auth.session_token", value: "fixture-m06", domain: "localhost", path: "/", secure: true, httpOnly: true, sameSite: "Lax" }]);
    const fairness = await publishAcceptancePoll(creator.request, ["Red", "Blue"], false, true);
    pollIds.push(fairness.pollId);
    const voterPage = await voter.newPage();
    const creatorPage = await creator.newPage();
    await voterPage.goto(`/p/${fairness.slug}`, { waitUntil: "commit" });
    await expectPublic(voterPage, voterPage.getByRole("radio", { name: "Red" }));
    await voterPage.getByText("Red", { exact: true }).first().click();
    await submitVoteInPage(voterPage);
    await voterPage.reload();
    await expectPublic(voterPage, voterPage.getByRole("heading", { name: "Your vote is recorded" }));
    await expect(voterPage.getByText("You chose Red.")).toBeVisible();
    await submitSuggestionInPage(voterPage, "Green");

    await creatorPage.goto(`/dashboard/polls/${fairness.pollId}/suggestions`, { waitUntil: "commit" });
    await expect(creatorPage.getByText("Green", { exact: true })).toBeVisible({ timeout: 90_000 });
    expect(await creatorPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await creatorPage.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(creatorPage.getByRole("dialog", { name: "Confirm this approval" })).toBeVisible();
    await creatorPage.getByRole("button", { name: "Cancel" }).click();
    await expect(creatorPage.getByRole("dialog", { name: "Confirm this approval" })).not.toBeVisible();
    await expect(creatorPage.locator('section[aria-label="pending suggestions"]').getByText("Green", { exact: true })).toBeVisible();
    await creatorPage.getByRole("button", { name: "Approve", exact: true }).click();
    await creatorPage.getByRole("button", { name: "Approve anyway" }).click();
    await expect(creatorPage.getByRole("button", { name: /approved \(1\)/i })).toBeVisible({ timeout: 90_000 });
    await expect(voterPage.getByText("Approved")).toBeVisible({ timeout: 90_000 });
    await expect(voterPage.getByText("You chose Red.")).toBeVisible();

    const sql = neon(testUrl);
    await sql`update poll_rounds set closes_at = now() - interval '1 second' where poll_id = ${fairness.pollId}`;
    await creatorPage.reload();
    await expect(creatorPage.getByText("This round is read-only; suggestions cannot be moderated.")).toBeVisible({ timeout: 90_000 });
    expect(await creatorPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await creatorPage.goto("about:blank");
    await voterPage.goto("about:blank");

    const capacity = await publishAcceptancePoll(creator.request, Array.from({ length: 9 }, (_, index) => `Choice ${index + 1}`), true, true);
    pollIds.push(capacity.pollId);
    await voterPage.goto(`/p/${capacity.slug}`, { waitUntil: "commit" });
    await expectPublic(voterPage, voterPage.getByLabel("Your suggestion"));
    await submitSuggestionInPage(voterPage, "Final A");
    const secondPage = await secondVoter.newPage();
    await secondPage.goto(`/p/${capacity.slug}`, { waitUntil: "commit" });
    await expectPublic(secondPage, secondPage.getByLabel("Your suggestion"));
    await submitSuggestionInPage(secondPage, "Final B");
    await creatorPage.goto(`/dashboard/polls/${capacity.pollId}/suggestions`, { waitUntil: "commit" });
    await expect(creatorPage.getByText("Final A", { exact: true })).toBeVisible({ timeout: 90_000 });
    await expect(creatorPage.getByText("Final B", { exact: true })).toBeVisible();
    await creatorPage.getByRole("listitem").filter({ hasText: "Final A" }).getByRole("button", { name: "Approve" }).click();
    await expect(creatorPage.getByText("10 of 10 voting options used.")).toBeVisible({ timeout: 90_000 });
    await expect(creatorPage.getByText("The option limit has been reached. Pending suggestions cannot be approved.")).toBeVisible();
    await expect(creatorPage.getByRole("listitem").filter({ hasText: "Final B" }).getByRole("button", { name: "Approve" })).toBeDisabled();
    expect(await creatorPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await creatorPage.goto("about:blank");
    await voterPage.goto("about:blank");
    await secondPage.goto("about:blank");

    const disabled = await publishAcceptancePoll(creator.request, ["Yes", "No"], true, false);
    pollIds.push(disabled.pollId);
    await voterPage.goto(`/p/${disabled.slug}`, { waitUntil: "commit" });
    await expectPublic(voterPage, voterPage.getByRole("radio", { name: "Yes" }));
    await expect(voterPage.getByRole("heading", { name: "Suggest an option" })).toHaveCount(0);
  } finally {
    await creator.close();
    await voter.close();
    await secondVoter.close();
    for (const pollId of pollIds) await removePoll(pollId);
  }
});
