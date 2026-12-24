/** What the page tests share. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { devStack, sql, testStack } from "../scripts/lib/stack";

/** True in the stack that bun run test:site makes. Anywhere else a test must not change anything. */
export const inTestStack = process.env.SITE === `http://${testStack.address}`;
export const version = process.env.SITE_VERSION ?? "dev";

/** What every page must be: readable by everyone, no wider than the screen, and without errors. */
export async function isSound(page: Page, errors: string[]) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(", ")}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  expect(errors).toEqual([]);
}

/** Shows the page in light or dark, and the pages after it, as if its button in the header was pressed. A dialog may be in the way of that button. */
export async function showIn(page: Page, mode: "light" | "dark") {
  await page.evaluate((mode) => {
    localStorage.setItem("mode", mode);
    document.documentElement.classList.toggle("dark", mode === "dark");
  }, mode);
}

/** Collects what goes wrong in the page of each test. */
export function watchErrors() {
  const errors: string[] = [];
  test.beforeEach(({ page }) => {
    errors.length = 0;
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  });
  return errors;
}

type Row = { course: string; courseId: number; lesson: string | null; lessonId: number | null };
let rows: Row[] | undefined;

/** The numbers in the database, also of drafts, which no page tells. */
function row(course: string, lesson?: string) {
  rows ??= JSON.parse(
    sql(inTestStack ? testStack : devStack, version, `SELECT json_agg(json_build_object('course', c.title, 'courseId', c.id, 'lesson', l.title, 'lessonId', l.id))
      FROM courses c LEFT JOIN chapters h ON h.course_id = c.id LEFT JOIN lessons l ON l.chapter_id = h.id`),
  ) as Row[];
  const found = rows.find((each) => each.course === course && (lesson === undefined || each.lesson === lesson));
  if (!found) throw new Error(`The database has no ${lesson ? `lesson "${lesson}" in ` : ""}course "${course}"`);
  return found;
}
export const courseId = (course: string) => row(course).courseId;
export const lessonId = (course: string, lesson: string) => row(course, lesson).lessonId!;

export const topicId = (name: string) => Number(sql(inTestStack ? testStack : devStack, version, `SELECT id FROM topics WHERE name = '${name}'`));

/**
 * Signs in with the practice server, as one of its people: "Rina", "Dimas" or "Admin Sari". Ends on the catalog, or on
 * `next`. Only the copies for building and testing have these people.
 */
export async function signIn(page: Page, name: string, next = "/") {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("button", { name: `Account menu for ${name}` })).toBeVisible();
}

/** Opens the account menu. A press before the page's script is ready does nothing, and on a busy PC a test is that fast. */
export async function openAccountMenu(page: Page) {
  // Not by its role: an open menu hides the rest of the page. And not by the menu: one that is closing can still be seen.
  const button = page.locator('[aria-label^="Account menu for "]');
  await expect(async () => {
    if ((await button.getAttribute("aria-expanded")) !== "true") await button.click({ timeout: 1_000 });
    await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}
