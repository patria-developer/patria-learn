import { expect, test } from "@playwright/test";
import { linux, testStack } from "../scripts/lib/stack";
import { courseId, inTestStack, lessonId } from "./helpers";

/** Only in the test stack: on another address this would stop a database somebody uses. */
const database = `${testStack.project}-db-1`;
test.skip(!inTestStack, "needs the stack that bun run test:site makes");

test.afterAll(() => {
  linux(["docker", "start", database], { stdio: "ignore" });
});

test("without a database the site says so, and works again after a retry", async ({ page, request }) => {
  test.setTimeout(90_000);
  const course = `/courses/${courseId("Intro to Git")}`;
  const lesson = `${course}/${lessonId("Intro to Git", "Branches")}`;
  linux(["docker", "stop", database], { stdio: "ignore" });

  const health = await request.get("/api/health");
  expect(health.status()).toBe(503);
  expect(await health.json()).toMatchObject({ ok: false, database: false, images: true });

  // A real error for search engines and alarms, not a friendly 200.
  expect((await page.goto("/"))?.status()).toBe(500);
  await expect(page.getByRole("heading", { name: "This page didn't load" })).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveTitle("This page didn't load · Patria Learn");
  for (const address of ["/?q=git", course, lesson]) expect((await request.get(address)).status(), address).toBe(500);
  await expect(page.locator('[data-page="catalog"]')).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/ECONN|postgres|select/i);

  linux(["docker", "start", database], { stdio: "ignore" });
  await expect(async () => {
    await page.getByRole("button", { name: "Try again" }).click({ timeout: 1_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Catalog" })).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 40_000 });
});
