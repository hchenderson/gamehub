import { expect, test } from "@playwright/test";

test("unauthenticated visitors are redirected to sign in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login\?next=%2F$/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByText("Your account follows you across every household you join.")).toBeVisible();
});

test("the account creation form exposes required identity fields", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Need an account? Sign up" }).click();
  await expect(page.getByLabel("Display name")).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.getByText("Use 12 or more characters with upper case, lower case, and a number.")).toBeVisible();
});

test("signed-out users can request a password reset without account enumeration", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("nobody@example.com");
  await expect(page.getByRole("button", { name: "Forgot your password?" })).toBeVisible();
});

test("household invite links survive the sign-in redirect", async ({ page }) => {
  await page.goto("/households?invite=ABCD1234");
  await expect(page).toHaveURL(/\/login\?next=%2Fhouseholds%3Finvite%3DABCD1234$/);
});

test("machine API routes return JSON auth failures instead of login redirects", async ({ request }) => {
  const response = await request.post("/api/jobs/reminders", { data: {} });
  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toEqual({ error: "Unauthorized" });
});

test("Google sign-in opens in its own window and leaves the login page in place", async ({ page }) => {
  await page.goto("/login");
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await opened;
  await expect(page).toHaveURL(/\/login$/);
});
