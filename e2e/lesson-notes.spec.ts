/** A member writes a note under a lesson. It signs people in and changes a course, so it runs in a throwaway stack only. */
import { expect, test, type Page } from "@playwright/test";
import { courseId, inTestStack, isSound, openAccountMenu, showIn, signInAsNew, watchErrors } from "./helpers";

// MAY_CHANGE is for another copy of the site that may be thrown away, with sample-data.sql in it.
test.skip(!inTestStack && !process.env.MAY_CHANGE, "signs people in and changes a course");
const errors = watchErrors();
const someone = () => `Notes ${Math.random().toString(36).slice(2, 8)}`;
const title = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const start = (page: Page) => page.getByRole("button", { name: "Write a note" });
const note = (page: Page) => page.getByRole("textbox", { name: "My note" });
/** What the line under the note says. It is there twice: to see, and for a screen reader. */
const says = (page: Page, words: string) => expect(page.locator('main [aria-hidden="true"]').filter({ hasText: words })).toBeVisible();
const figma = "Figma auto layout";

/** Types a note and waits until the site has it. */
async function write(page: Page, words: string) {
  const answer = page.waitForResponse((response) => response.url().endsWith("/note") && response.ok());
  await note(page).fill(words);
  await answer;
  await says(page, "Saved");
}

/** Opens the first lesson of the course. */
async function read(page: Page) {
  await page.goto(`/courses/${courseId(figma)}`);
  await page.locator('[data-page="course"]').getByRole("link", { name: /Turn it on/ }).click();
  await expect(title(page, "Turn it on")).toBeVisible();
}

test("a visitor reads as before: nothing about notes, and no script for them either", async ({ page, request }) => {
  const scripts = new Set<string>();
  page.on("request", (asked) => asked.resourceType() === "script" && scripts.add(asked.url()));
  await read(page);
  await expect(page.getByRole("navigation", { name: "Previous and next lesson" })).toBeVisible();
  await expect(start(page)).toHaveCount(0);
  await expect(note(page)).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  expect(scripts.size).toBeGreaterThan(5);
  for (const script of scripts) expect((await (await request.get(script)).text()).includes("Write a note"), script).toBe(false);
});

test("a note saves by itself, and is there again after Back, on another device, and for nobody else", async ({ page, browser, baseURL }) => {
  test.setTimeout(90_000);
  const name = someone();
  await signInAsNew(page, name);
  await read(page);
  await expect(note(page)).toHaveCount(0);
  await start(page).press("Enter");
  await expect(note(page)).toBeFocused();
  await expect(start(page)).toHaveCount(0);
  await says(page, "It saves by itself.");
  const next = page.getByRole("link", { name: /^Next: / });
  const before = await next.boundingBox();
  await write(page, "Select the layers first.");
  expect(await next.boundingBox(), "nothing moves under it").toEqual(before);

  // To the next lesson before the timer: what was typed last goes along.
  await note(page).fill("Select the layers first.\n  Then Shift A.");
  await page.getByRole("link", { name: /^Next: / }).click();
  await expect(title(page, "Padding and spacing")).toBeVisible();
  // Each lesson has its own.
  await expect(start(page)).toBeVisible();
  await page.goBack();
  await expect(title(page, "Turn it on")).toBeVisible();
  await expect(note(page)).toHaveValue("Select the layers first.\n  Then Shift A.");
  // And what Back showed can be written on.
  await write(page, "Shift A.");

  const phone = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } });
  await signInAsNew(phone, name);
  await read(phone);
  await expect(note(phone)).toHaveValue("Shift A.");
  await phone.close();
  const other = await browser.newPage({ baseURL });
  await signInAsNew(other, someone());
  await read(other);
  await expect(start(other)).toBeVisible();
  await expect(other.getByText("Shift A.")).toHaveCount(0);
  await other.close();

  await page.emulateMedia({ media: "print" });
  await expect(title(page, "Turn it on")).toBeVisible();
  await expect(note(page)).toBeHidden();
  await page.emulateMedia({ media: "screen" });

  // Emptied, it's gone. The page goes away before the answer, so the tab still has it as not saved. It doesn't ask about that.
  await note(page).fill("");
  await page.reload();
  await expect(note(page)).toHaveValue("");
  await expect(page.getByRole("button", { name: "Use them" })).toHaveCount(0);
  // From the next visit on there is only the button again.
  await page.reload();
  await expect(start(page)).toBeVisible();
});

test("two tabs never overwrite each other without saying so", async ({ page, context }) => {
  test.setTimeout(60_000);
  await signInAsNew(page, someone());
  await read(page);
  await start(page).click();
  const second = await context.newPage();
  await read(second);
  await start(second).click();
  await expect(note(second)).toBeFocused();
  await write(page, "From the first tab");
  await note(second).fill("From the second tab");
  await says(second, "This was changed somewhere else");
  // The words are still there to copy, and a reload shows what was saved.
  await expect(note(second)).toHaveValue("From the second tab");
  await page.reload();
  await expect(note(page)).toHaveValue("From the first tab");
});

test("a note that can't be saved isn't lost: signed out meanwhile, and signed in again", async ({ page, context }) => {
  test.setTimeout(60_000);
  const name = someone();
  await signInAsNew(page, name);
  await read(page);
  await start(page).click();
  await write(page, "One");
  const cookies = await context.cookies();
  await context.clearCookies();
  await note(page).fill("One and two");
  await says(page, "You're signed out.");
  await expect(page.getByRole("link", { name: "Sign in in a new tab" })).toBeVisible();
  // A link asks first.
  await page.getByRole("link", { name: /^Next: / }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Leave without saving?");
  await page.getByRole("button", { name: "Stay here" }).click();
  await context.addCookies(cookies);
  await page.getByRole("button", { name: "Try again" }).click();
  await says(page, "Saved");
  // Signing out waits for what was typed a moment ago.
  await note(page).fill("One, two and three");
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await signInAsNew(page, name);
  await read(page);
  await expect(note(page)).toHaveValue("One, two and three");
});

test("the note is sound in light, in dark and on a phone", async ({ page }) => {
  test.slow();
  await signInAsNew(page, someone());
  await read(page);
  await start(page).click();
  await write(page, "A long word: " + "unbreakable".repeat(20));
  for (const [mode, width] of [["light", 1280], ["dark", 1280], ["light", 390], ["dark", 320]] as const) {
    await page.setViewportSize({ width, height: 844 });
    await showIn(page, mode);
    await isSound(page, errors);
  }
});
