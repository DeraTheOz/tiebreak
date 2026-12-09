// Browser journeys against the loopback-only managed-protocol fixture, never real Neon.
import { expect, test } from "@playwright/test";

const appAlert = (page: import("@playwright/test").Page) => page.locator('p[role="alert"]');

test("public landing and demo preview do not require an account", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Tiebreak home" }).locator("img")).toHaveAttribute("src", /logo\.png/);
  await expect(
    page.getByRole("heading", { name: /Stop going back and forth/ }),
  ).toBeVisible();
  const demo = await page.goto("/demo");
  expect(demo?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "The interactive demo is on its way." })).toBeVisible();
  await page.goto("/p/example");
  await expect(page.getByRole("heading", { name: "Could not load this poll" })).toBeVisible();
  expect(page.url()).not.toContain("sign-in");
});

test("new poll form previews rules and blocks duplicate options", async ({ page, context }) => {
  await context.addCookies([{ name: "__Secure-neon-auth.session_token", value: "fixture-creator-a", domain: "localhost", path: "/", secure: true, httpOnly: true, sameSite: "Lax" }]);
  await page.goto("/dashboard/polls/new");
  await expect(page.getByRole("link", { name: "Tiebreak home" }).locator("img")).toHaveAttribute("src", /logo\.png/);
  await expect(page.getByRole("heading", { name: "Let’s settle something." })).toBeVisible();
  await page.getByLabel("Poll question").fill("Where should we eat?");
  await page.getByRole("textbox", { name: "Option 1" }).fill("Café");
  await page.getByRole("textbox", { name: "Option 2" }).fill(" Café ");
  await page.getByRole("button", { name: "Publish poll" }).click();
  await expect(page.getByText("Check every option and remove duplicates.")).toBeVisible();
  await page.getByRole("textbox", { name: "Option 2" }).fill("Park");
  await page.getByRole("radio", { name: "Multiple choices" }).click();
  await expect(page.getByText("up to 2 choices", { exact: false })).toBeVisible();
  await page.getByRole("radio", { name: "Multiple choices" }).press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "One choice" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radio", { name: "One choice" }).press("ArrowRight");
  await page.getByRole("radio", { name: "Custom date" }).click();
  await expect(page.getByRole("button", { name: "Later hour" })).toBeDisabled();
  await expect(page.locator(".tiebreak-calendar")).toBeVisible();
  await page.locator(".tiebreak-calendar .rdp-day_button:enabled").last().click();
  await expect(page.getByRole("button", { name: "Later hour" })).toBeEnabled();
  await page.getByRole("button", { name: "Later minute" }).click();
  await expect(page.locator('input[type="radio"], input[type="datetime-local"], select')).toHaveCount(0);
  await page.getByRole("radio", { name: "After a set time" }).click();
  await page.getByRole("button", { name: /^More settings/ }).click();
  const voteChanges = page.getByRole("checkbox", { name: "Allow people to change their vote" });
  const suggestions = page.getByRole("checkbox", { name: "Allow people to suggest options" });
  await expect(voteChanges).toHaveAttribute("aria-checked", "true");
  await expect(suggestions).toHaveAttribute("aria-checked", "false");
  await voteChanges.click();
  await suggestions.press("Space");
  await expect(voteChanges).toHaveAttribute("aria-checked", "false");
  await expect(suggestions).toHaveAttribute("aria-checked", "true");
  await expect(page.locator('input[type="checkbox"]')).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Where should we eat?" }).first()).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByText("Preview the poll", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Where should we eat?" }).last()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
test("signed-out and unverified users cannot open the dashboard", async ({
  page,
  context,
}) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in\?returnTo=/);
  await context.addCookies([
    {
      name: "__Secure-neon-auth.session_token",
      value: "fixture-unverified",
      domain: "localhost",
      path: "/",
      secure: true,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/verify-email/);
  await expect(
    page.getByRole("heading", { name: "Check your inbox." }),
  ).toBeVisible();
});
test("registration uses the first code without another send and confirms verification", async ({
  page,
}) => {
  let sends = 0;
  await page.route(
    "**/api/auth/email-otp/send-verification-otp",
    async (route) => {
      sends++;
      await route.continue();
    },
  );
  await page.goto("/sign-up");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(
    page.getByText("Enter your name.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Your name", { exact: true }).fill("Alex");
  await page.getByLabel("Email address").fill("alex@example.test");
  await page.getByLabel("Password", { exact: true }).fill("fixture-password");
  await page
    .getByRole("button", { name: "Show password", exact: true })
    .click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
  await page.getByLabel("Confirm password", { exact: true }).fill("fixture-password");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page).toHaveURL(/\/sign-up$/);
  await expect(
    page.getByRole("heading", { name: "Check your inbox." }),
  ).toBeVisible();
  await expect(page.getByText("Account created. Check your inbox for the verification code.")).toBeVisible();
  await expect(page.getByText("alex@example.test", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveCount(0);
  expect(sends).toBe(0);
  await page.getByLabel("Verification code", { exact: true }).fill("000000");
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(appAlert(page)).toContainText("invalid, expired");
  await page.getByLabel("Verification code", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Verify email", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
test("returning verification asks for the sign-up email before using an existing code", async ({
  page,
}) => {
  let sends = 0;
  await page.route(
    "**/api/auth/email-otp/send-verification-otp",
    async (route) => {
      sends++;
      await route.continue();
    },
  );
  await page.goto("/verify-email");
  await page
    .getByLabel("Email used to create your account")
    .fill("wrong@example.test");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  expect(sends).toBe(0);
  await page.getByLabel("Verification code").fill("123456");
  await page.getByRole("button", { name: "Verify email" }).click();
  await expect(appAlert(page)).toContainText("invalid, expired");
  await page.getByRole("button", { name: "Use a different email" }).click();
  await page
    .getByLabel("Email used to create your account")
    .fill("alex@example.test");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Verification code").fill("123456");
  await page.getByRole("button", { name: "Verify email" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
test("sign-in preserves values on error, rejects open redirects, restores session and signs out", async ({
  page,
}) => {
  await page.goto("/sign-in?returnTo=https://evil.test");
  await page.getByLabel("Email address").fill("alex@example.test");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(appAlert(page)).toContainText(
    "Sign-in wasn't completed",
  );
  await expect(page.getByLabel("Email address")).toHaveValue(
    "alex@example.test",
  );
  await page.getByLabel("Password", { exact: true }).fill("fixture-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.reload();
  await expect(page.getByRole("heading")).toHaveText("Your polls, Alex.");
  await page.goto("/sign-in");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in\?returnTo=/);
});
test("recovery carries the email, resends inline and returns to sign-in", async ({
  page,
}) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email address").fill("unknown@example.test");
  await page.getByRole("button", { name: "Send reset code" }).click();
  await expect(page).toHaveURL(/\/reset-password$/);
  await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveValue("unknown@example.test");
  await expect(page.getByLabel("Email address")).toHaveAttribute("readonly", "");
  await page.goBack();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.getByLabel("Email address")).toHaveValue("");
  await page.getByLabel("Email address").fill("alex@example.test");
  await page.getByRole("button", { name: "Send reset code" }).click();
  await expect(page).toHaveURL(/\/reset-password$/);
  await expect(page.getByLabel("Email address")).toHaveValue("alex@example.test");
  await page.getByRole("button", { name: "Resend code" }).click();
  await expect(page.getByRole("button", { name: /Resend in \d+s/ })).toBeDisabled();
  await page.getByLabel("Reset code").fill("fixture-invalid");
  await page.getByLabel("New password", { exact: true }).fill("fresh-password");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("fresh-password");
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(appAlert(page)).toContainText(
    "invalid, expired or already used",
  );
  await page.getByLabel("Reset code").fill("fixture-valid");
  await page.getByLabel("New password", { exact: true }).fill("fresh-password");
  await page
    .getByLabel("Confirm password", { exact: true })
    .fill("fresh-password");
  await page
    .getByRole("button", { name: "Reset password", exact: true })
    .click();
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(page.url()).not.toContain("otp=");
});
test("Google failure is recoverable, with no raw provider errors", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(appAlert(page)).toContainText("couldn't complete");
});
test("mobile layout and keyboard error focus", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/sign-up");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await expect(page.getByLabel("Your name", { exact: true })).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "/tmp/tiebreak-m02-mobile.png",
    fullPage: true,
  });
});

test("credential requests share a lock with Google and recover after failure", async ({
  page,
}) => {
  await page.goto("/sign-in?returnTo=//evil.test");
  let requests = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/auth/sign-in/email", async (route) => {
    requests++;
    await gate;
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        code: "AUTH_FAILED",
        message: "private provider detail",
      }),
    });
  });
  await page.getByLabel("Email address").fill("alex@example.test");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator("form")).toHaveAttribute("aria-busy", "true");
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeDisabled();
  // Dispatch a second form event even while the visible submit control is disabled.
  await page.locator("form").dispatchEvent("submit");
  release();
  await expect(appAlert(page)).toContainText(
    "Sign-in wasn't completed",
  );
  await expect(page.locator("form")).toHaveAttribute("aria-busy", "false");
  expect(requests).toBe(1);
  await expect(page.getByLabel("Email address")).toHaveValue(
    "alex@example.test",
  );
  await expect(appAlert(page)).not.toContainText(
    "private provider detail",
  );
  await page.unroute("**/api/auth/sign-in/email");
  await page.getByLabel("Password", { exact: true }).fill("fixture-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("returning verification does not send on continue and resend failure remains retryable", async ({
  page,
}) => {
  let sends = 0;
  await page.route(
    "**/api/auth/email-otp/send-verification-otp",
    async (route) => {
      sends++;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ code: "AUTH_UNAVAILABLE" }),
      });
    },
  );
  await page.goto("/verify-email");
  await expect(
    page.getByRole("button", { name: "Continue", exact: true }),
  ).toBeVisible();
  expect(sends).toBe(0);
  await page
    .getByLabel("Email used to create your account")
    .fill("alex@example.test");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  expect(sends).toBe(0);
  await page.getByRole("button", { name: "Resend code", exact: true }).click();
  await expect(appAlert(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Resend code", exact: true }),
  ).toBeEnabled();
  expect(sends).toBe(1);
  await page.unroute("**/api/auth/email-otp/send-verification-otp");
  await page.getByRole("button", { name: "Resend code", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Resend code", exact: true }),
  ).toBeEnabled();
});

test("failed sign-out retains the authenticated page and supports retry", async ({
  page,
  context,
}) => {
  await context.addCookies([
    {
      name: "__Secure-neon-auth.session_token",
      value: "fixture-creator-a",
      domain: "localhost",
      path: "/",
      secure: true,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.goto("/dashboard");
  await page.route("**/api/auth/sign-out", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ code: "AUTH_UNAVAILABLE" }),
    }),
  );
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(appAlert(page)).toHaveText(
    "Sign-out wasn't confirmed. Please try again.",
  );
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("button", { name: "Sign out", exact: true }),
  ).toBeEnabled();
  await page.unroute("**/api/auth/sign-out");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});
