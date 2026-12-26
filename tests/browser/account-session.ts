import { randomUUID } from "node:crypto";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import type { Account } from "../../shared/accounts";

// The Playwright server uses an isolated in-memory database and this explicit test-only bootstrap.
export const TEST_OWNER = { username: "TestOwner", password: "browser fixture password only" };
export async function loginTestOwner(request: APIRequestContext): Promise<Account> {
  let response = await request.post("/api/account/login", { data: TEST_OWNER });
  if (response.status() === 401) response = await request.post("/api/account/register", { data: {
    ...TEST_OWNER, invitation: "browser-test-admin-invite-only-for-ephemeral-test-server"
  } });
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()).account;
}

/**
 * Opens the start screen signed in with the role "developer", which shows the test tools of games against bots.
 * The account exists only in this page's answers: such games run on the phone itself, without the account server.
 */
export async function openAsDeveloper(page: Page, displayName = "Anna") {
  let account: Account = { id: `acct_${randomUUID()}`, username: "Entwicklung", role: "developer", settings: { displayName, sound: true } };
  await page.route("**/api/account/me", route => route.fulfill({ json: { account } }));
  await page.route("**/api/account/settings", route => {
    account = { ...account, settings: route.request().postDataJSON() };
    return route.fulfill({ json: { account } });
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Konto:/ })).toBeVisible();
}
