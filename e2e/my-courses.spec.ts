/** A member's own list. It signs people in, so it runs in a throwaway stack only. */
import { expect, test, type Page } from "@playwright/test";
import { inTestStack, isSound, signIn, watchErrors } from "./helpers";

// MAY_CHANGE is for another copy of the site that may be thrown away, with sample-data.sql in it.
test.skip(!inTestStack && !process.env.MAY_CHANGE, "signs people in");
const errors = watchErrors();

const item = (page: Page, title: string) => page.getByRole("list", { name: "My courses" }).getByRole("listitem").filter({ has: page.getByRole("heading", { name: title, exact: true }) });

test("nobody signed in is asked to, and comes back to the list", async ({ request }) => {
  const answer = await request.get("/my-courses", { maxRedirects: 0 });
  expect([answer.status(), answer.headers().location]).toEqual([307, "/sign-in?next=%2Fmy-courses"]);
});

// The admin's tests take one of Rina's courses off for a moment, so this looks at others.
test("a member sees their courses with the state of each", async ({ page }) => {
  await signIn(page, "Rina");
  await page.goto("/my-courses");
  for (const [title, state] of [
    ["Animation with CSS", "Draft"],
    ["Keyboard friendly pages", "Published"],
    ["Naming CSS classes", "Unpublished"],
    ["Learn all of CSS in one hour", "Taken off by an admin"],
  ] as const) {
    await expect(item(page, title).getByText(state, { exact: true })).toBeVisible();
    await expect(item(page, title)).toContainText(/Changed (just now|\d+ (minute|hour|day|month|year)s? ago)/);
    await expect(item(page, title).getByRole("link", { name: title })).toHaveAttribute("href", /^\/my-courses\/\d+$/);
    await expect(item(page, title).getByRole("link", { name: "See what readers see" })).toHaveCount(state === "Published" ? 1 : 0);
  }
  await expect(page.getByRole("list", { name: "My courses" })).not.toContainText("Figma auto layout");
  await item(page, "Keyboard friendly pages").getByRole("link", { name: "See what readers see" }).click();
  await expect(page.locator('[data-page="course"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test("someone without a course is told what will be here", async ({ page }) => {
  // The practice server takes any other name, and that person has written nothing.
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByLabel("Another name").fill("Wulan");
  await page.getByRole("button", { name: "Sign in with this name" }).click();
  await expect(page.getByRole("button", { name: "Account menu for Wulan" })).toBeVisible();
  await page.goto("/my-courses");
  await expect(page.getByRole("heading", { name: "No courses yet" })).toBeVisible();
  await expect(page.locator('[data-page="my-courses"]').getByRole("link", { name: "Write a course" })).toHaveAttribute("href", "/my-courses/new");
  await isSound(page, errors);
});

test("the list is sound in light, in dark and on a phone", async ({ page }) => {
  await signIn(page, "Rina");
  for (const [colorScheme, width] of [["light", 1280], ["dark", 1280], ["light", 390], ["dark", 320]] as const) {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/my-courses");
    await expect(page.locator('[data-page="my-courses"]')).toBeVisible();
    await isSound(page, errors);
  }
});
