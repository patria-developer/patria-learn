import { expect, test } from "@playwright/test";
import { inTestStack, isSound, watchErrors } from "./helpers";

/** Runs before the courses go in. */
test.skip(!inTestStack, "needs the empty stack that bun run test:site makes");
const errors = watchErrors();

test("without any course the catalog says so, and offers nothing to search", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Patria Learn");
  await expect(page.getByRole("heading", { level: 1, name: "Catalog" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No courses yet" })).toBeVisible();
  await expect(page.locator('[data-page="catalog"]')).toContainText("The first ones will show up here.");
  await expect(page.getByRole("main").getByRole("searchbox")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Topics" })).toHaveCount(0);
  await isSound(page, errors);
  // Nor when something is asked for.
  await page.goto("/?q=git");
  await expect(page.getByRole("heading", { name: "No courses yet" })).toBeVisible();
});
