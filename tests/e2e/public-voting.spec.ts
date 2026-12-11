// Synthetic API responses exercise the browser layout; database contracts need the isolated suite.
import { expect, test } from "@playwright/test";

const slug = "a".repeat(24);
const roundId = "b".repeat(24);
const redId = "c".repeat(24);
const blueId = "d".repeat(24);

function poll(state: "open" | "voted", mode: "single" | "multiple" = "single") {
  return {
    slug, question: "Which very long option should our group choose for Saturday?",
    round: {
      id: roundId, number: 1, kind: "original", status: "active", description: "Pick what works for everyone.",
      openedAt: "2026-12-01T12:00:00.000Z", closesAt: null, closedAt: null,
      config: { votingMode: mode, maxSelections: mode === "single" ? 1 : 2,
        identityMode: "anonymous", resultsVisibility: "after_vote", allowVoteChanges: true, allowSuggestions: false },
      options: [{ id: redId, label: "The café with a very long descriptive name", position: 1 },
        { id: blueId, label: "The park", position: 2 }],
    },
    serverTime: "2026-12-01T12:00:00.000Z",
    viewer: { hasBallot: state === "voted", ballot: state === "voted" ? { optionIds: [redId], revision: 1 } : null,
      identity: null, canVote: state === "open", canChangeVote: state === "voted", canSuggest: false },
    results: state === "voted" ? { state: "visible", ballotCount: 1, selectionCount: 1,
      options: [{ id: redId, selectionCount: 1 }, { id: blueId, selectionCount: 0 }], leaderIds: [redId], outcome: null }
      : { state: "locked" },
  };
}

test("anonymous mobile vote renders locked results, confirms and restores a ballot", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  let current = poll("open");
  await page.route(`**/api/v1/public/polls/${slug}/guest`, (route) => route.fulfill({ json: { data: { recognized: true } } }));
  await page.route(`**/api/v1/public/polls/${slug}`, (route) => route.fulfill({ json: { data: current } }));
  await page.route(`**/api/v1/public/polls/${slug}/rounds/${roundId}/ballot`, async (route) => {
    const body = route.request().postDataJSON();
    expect(body).toMatchObject({ optionIds: [redId], expectedRevision: null });
    current = poll("voted");
    await route.fulfill({ status: 201, json: { data: current } });
  });
  await page.goto(`/p/${slug}`);
  await expect(page.getByText("Vote to see the current results.")).toBeVisible();
  await page.getByText("The café with a very long descriptive name", { exact: true }).click();
  await expect(page.getByRole("radio", { name: "The café with a very long descriptive name" })).toBeChecked();
  await page.getByRole("button", { name: "Submit vote" }).click();
  await expect(page.getByRole("heading", { name: "Vote recorded!" })).toBeVisible();
  await expect(page.getByText("1 ballot recorded.", { exact: false })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your vote is recorded" })).toBeVisible();
});

test("multiple choice respects its maximum before submission", async ({ page }) => {
  const current = poll("open", "multiple");
  current.round.options.push({ id: "e".repeat(24), label: "The museum", position: 3 });
  await page.route(`**/api/v1/public/polls/${slug}/guest`, (route) => route.fulfill({ json: { data: { recognized: true } } }));
  await page.route(`**/api/v1/public/polls/${slug}`, (route) => route.fulfill({ json: { data: current } }));
  await page.goto(`/p/${slug}`);
  await page.getByText("The park", { exact: true }).click();
  await page.getByText("The museum", { exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "The café with a very long descriptive name" })).toBeDisabled();
  await page.getByText("The park", { exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "The café with a very long descriptive name" })).toBeEnabled();
});

test("named participation keeps a locally generated avatar with the first ballot", async ({ page }) => {
  let current = poll("open");
  current.round.config.identityMode = "named";
  await page.route(`**/api/v1/public/polls/${slug}/guest`, (route) => route.fulfill({ json: { data: { recognized: true } } }));
  await page.route(`**/api/v1/public/polls/${slug}`, (route) => route.fulfill({ json: { data: current } }));
  await page.route(`**/api/v1/public/polls/${slug}/rounds/${roundId}/ballot`, async (route) => {
    const body = route.request().postDataJSON();
    expect(body.identity).toMatchObject({ displayName: "Alex", avatarStyle: "adventurer" });
    expect(body.identity.avatarSeed).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    current = poll("voted");
    current.round.config.identityMode = "named";
    current.viewer.identity = body.identity;
    await route.fulfill({ status: 201, json: { data: current } });
  });
  await page.goto(`/p/${slug}`);
  await expect(page.getByAltText("Your selected avatar")).toHaveAttribute("src", /^data:image\/svg\+xml/);
  await page.getByLabel("Display name").fill("Alex");
  await page.getByRole("button", { name: "Try another avatar" }).click();
  await page.getByText("The park", { exact: true }).click();
  await page.getByRole("button", { name: "Submit vote" }).click();
  await expect(page.getByText("Voting as Alex")).toBeVisible();
});

test("vote replacement sends the current revision and preserves ballot count", async ({ page }) => {
  let current = poll("voted");
  await page.route(`**/api/v1/public/polls/${slug}/guest`, (route) => route.fulfill({ json: { data: { recognized: true } } }));
  await page.route(`**/api/v1/public/polls/${slug}`, (route) => route.fulfill({ json: { data: current } }));
  await page.route(`**/api/v1/public/polls/${slug}/rounds/${roundId}/ballot`, async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ optionIds: [blueId], expectedRevision: 1 });
    current = poll("voted");
    current.viewer.ballot = { optionIds: [blueId], revision: 2 };
    current.results = { state: "visible", ballotCount: 1, selectionCount: 1,
      options: [{ id: redId, selectionCount: 0 }, { id: blueId, selectionCount: 1 }], leaderIds: [blueId], outcome: null };
    await route.fulfill({ status: 200, json: { data: current } });
  });
  await page.goto(`/p/${slug}`);
  await page.getByRole("button", { name: "Change vote" }).click();
  await page.locator("fieldset").getByText("The park", { exact: true }).click();
  await page.getByRole("button", { name: "Save changed vote" }).click();
  await expect(page.getByText("You chose The park.")).toBeVisible();
  await expect(page.getByText("1 ballot recorded.", { exact: false })).toBeVisible();
});

test("mobile suggestions persist across refresh and remain separate from voting", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const current = poll("open");
  current.round.config.allowSuggestions = true;
  current.viewer.canSuggest = true;
  const items: { id: string; label: string; status: "pending"; createdAt: string; moderatedAt: null; actionable: true }[] = [];
  await page.route(`**/api/v1/public/polls/${slug}/guest`, (route) => route.fulfill({ json: { data: { recognized: true } } }));
  await page.route(`**/api/v1/public/polls/${slug}`, (route) => route.fulfill({ json: { data: current } }));
  await page.route(`**/api/v1/public/polls/${slug}/rounds/${roundId}/suggestions/mine`, (route) => route.fulfill({ json: { data: { roundId, roundClosed: false, items } } }));
  await page.route(`**/api/v1/public/polls/${slug}/rounds/${roundId}/suggestions`, async (route) => {
    const body = route.request().postDataJSON();
    expect(body).toEqual({ label: "Fried rice" });
    items.unshift({ id: "s".repeat(24), label: "Fried rice", status: "pending", createdAt: new Date().toISOString(), moderatedAt: null, actionable: true });
    await route.fulfill({ status: 201, json: { data: { id: items[0].id, label: items[0].label, status: "pending", createdAt: items[0].createdAt } } });
  });
  await page.goto(`/p/${slug}`);
  await page.getByLabel("Your suggestion").fill("Fried rice");
  await page.getByRole("button", { name: "Send suggestion" }).click();
  await expect(page.getByText("Pending review")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Fried rice" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Pending review")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
