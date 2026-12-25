import { expect, test } from "@playwright/test";
import { linux, testStack } from "../scripts/lib/stack";
import { courseId, cutLetters, inTestStack, lessonId } from "./helpers";

/** Only in the test stack: on another address this would stop a site somebody uses. */
const database = `${testStack.project}-db-1`;
const app = `${testStack.project}-app-1`;
test.skip(!inTestStack, "needs the stack that bun run test:site makes");

test.afterAll(() => {
  linux(["docker", "start", database, app], { stdio: "ignore" });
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
  expect(await cutLetters(page)).toEqual([]);
  for (const address of ["/?q=git", course, lesson]) expect((await request.get(address)).status(), address).toBe(500);
  await expect(page.locator('[data-page="catalog"]')).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/ECONN|postgres|select/i);

  // A try that fails leaves the focus where it was.
  const again = page.getByRole("button", { name: "Try again" });
  await Promise.all([page.waitForResponse((response) => response.request().headers().rsc !== undefined), again.press("Enter")]);
  await expect(again).toBeFocused({ timeout: 20_000 });

  linux(["docker", "start", database], { stdio: "ignore" });
  await expect(async () => {
    await page.getByRole("button", { name: "Try again" }).click({ timeout: 1_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Catalog" })).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 40_000 });
});

test("without the app nginx says so, in words that can be read on a phone too", async ({ page, request }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  linux(["docker", "stop", "--time", "2", app], { stdio: "ignore" });
  const answer = await page.goto("/");
  expect(answer?.status()).toBe(503);
  expect(answer?.headers()["retry-after"]).toBe("10");
  await expect(page.getByRole("heading", { name: "The site isn't answering right now" })).toBeVisible();
  expect(await cutLetters(page)).toEqual([]);
  // Without its own width a phone shows a page as if it were 980 px wide, with tiny letters.
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /width=device-width/);

  linux(["docker", "start", app], { stdio: "ignore" });
  await expect.poll(async () => (await request.get("/api/health")).status(), { timeout: 40_000 }).toBe(200);
});
