/** A member's own list. It signs people in, so it runs in a throwaway stack only. */
import { expect, test, type Page } from "@playwright/test";
import { inTestStack, isSound, showIn, signIn, watchErrors } from "./helpers";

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
    ["Learn all of CSS in one hour", "Taken off"],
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

test("a member can look at the drafts only, or at another state", async ({ page, request }) => {
  expect((await request.get("/my-courses?show=other", { maxRedirects: 0 })).status()).toBe(404);
  expect((await request.get("/my-courses?show=draft", { maxRedirects: 0 })).headers().location).toBe("/sign-in?next=%2Fmy-courses%3Fshow%3Ddraft");
  await signIn(page, "Rina");
  await page.goto("/my-courses");
  const show = page.getByRole("navigation", { name: "Show" }).getByRole("link");
  // Each page is compared with itself only, because the admin's tests change one of these courses meanwhile.
  const look = () =>
    page.evaluate(() => {
      const count = (link: Element) => Number(/\d+$/.exec(link.textContent)![0]);
      const links = [...document.querySelectorAll('nav[aria-label="Show"] a')];
      return { shown: document.querySelectorAll('ul[aria-label="My courses"] > li').length, chosen: count(links.find((link) => link.ariaCurrent)!), states: links.slice(1).map(count) };
    });
  const all = await look();
  expect(all.chosen).toBe(all.shown);
  expect(all.states.reduce((sum, count) => sum + count, 0)).toBe(all.shown);
  for (const state of ["draft", "published", "unpublished", "taken-off"]) {
    await page.goto(`/my-courses?show=${state}`);
    const { shown, chosen } = await look();
    expect(shown, state).toBeGreaterThan(0);
    expect(chosen, state).toBe(shown);
  }
  await page.goto("/my-courses");
  await show.filter({ hasText: "Drafts" }).click();
  await expect(page).toHaveURL(/\?show=draft$/);
  await expect(item(page, "Animation with CSS")).toBeVisible();
  await expect(item(page, "Keyboard friendly pages")).toHaveCount(0);
  await isSound(page, errors);
});

test("a state without courses says so", async ({ page }) => {
  await signIn(page, "Dimas");
  await page.goto("/my-courses?show=draft");
  await expect(page.getByRole("heading", { name: "You have no drafts." })).toBeVisible();
  await isSound(page, errors);
  await page.getByRole("link", { name: /^Show all( [0-9]+)? courses$/ }).click();
  await expect(page).toHaveURL(/\/my-courses$/);
});

test("someone without a course is told what will be here", async ({ page }) => {
  // The practice server takes any other name, and that person has written nothing.
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByLabel("Another name").fill("Wulan");
  await page.getByRole("button", { name: "Sign in with this name" }).click();
  await expect(page.getByRole("button", { name: "Account menu for Wulan" })).toBeVisible();
  await page.goto("/my-courses");
  await expect(page.getByRole("heading", { name: "You have not written a course yet" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Show" })).toHaveCount(0);
  await expect(page.locator('[data-page="my-courses"]').getByRole("link", { name: "Write a course" })).toHaveAttribute("href", "/my-courses/new");
  await isSound(page, errors);
});

test("the list is sound in light, in dark and on a phone", async ({ page }) => {
  await signIn(page, "Rina");
  for (const [mode, width] of [["light", 1280], ["dark", 1280], ["light", 390], ["dark", 320]] as const) {
    await showIn(page, mode);
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/my-courses");
    await expect(page.locator('[data-page="my-courses"]')).toBeVisible();
    await isSound(page, errors);
  }
});
