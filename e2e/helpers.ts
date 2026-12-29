/** What the page tests share. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { devStack, sql, testStack } from "../scripts/lib/stack";

/** True in the stack that bun run test:site makes. Anywhere else a test must not change anything. */
export const inTestStack = process.env.SITE === `http://${testStack.address}`;
export const version = process.env.SITE_VERSION ?? "dev";

/** What every page must be: readable by everyone, no wider than the screen, and without errors. */
export async function isSound(page: Page, errors: string[]) {
  const look = async () => (await new AxeBuilder({ page }).analyze()).violations;
  let violations = await look();
  // While a page refreshes, its title can be gone for a moment. One that stays without fails here.
  if (violations.some(({ id }) => id === "document-title")) {
    await expect(page).toHaveTitle(/./);
    violations = await look();
  }
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(", ")}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  expect(await cutLetters(page)).toEqual([]);
  expect(errors).toEqual([]);
}

/**
 * Texts in a box that hides what doesn't fit, such as one that ends in "…", and that is too low for the tail of a "g" or
 * the accent of an "É". It counts for every text in such a box: the next title may have the letter that this one hasn't.
 * Not looked at: boxes that scroll, and what is typed in a field.
 */
export const cutLetters = (page: Page) =>
  page.evaluate(() => {
    const pen = document.createElement("canvas").getContext("2d")!;
    const cut = new Set<string>();
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let text = texts.nextNode(); text; text = texts.nextNode()) {
      const from = text.parentElement!;
      if (!text.nodeValue!.trim() || !from.checkVisibility()) continue;
      const style = getComputedStyle(from);
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const letters = pen.measureText("Égjpqy");
      const range = document.createRange();
      range.selectNodeContents(text);
      let lines = [...range.getClientRects()].filter((line) => line.width);
      for (let box: Element | null = from; box && box !== document.body; box = box.parentElement) {
        const { overflowY, display, position } = getComputedStyle(box);
        if (display === "inline" || overflowY === "visible") continue;
        const { top, bottom, width } = box.getBoundingClientRect();
        // What is scrolled out of a list isn't on the screen, so a box around that list doesn't cut it.
        if (overflowY === "auto" || overflowY === "scroll") {
          lines = lines.filter((line) => line.top >= top && line.bottom <= bottom);
          continue;
        }
        // Words for screen readers only are in a box of one pixel.
        if (width <= 1 && position === "absolute") break;
        for (const line of lines) {
          const baseline = line.top + letters.fontBoundingBoxAscent;
          // A line further down is hidden on purpose.
          if (baseline <= top || baseline >= bottom) continue;
          const [above, below] = [top - (baseline - letters.actualBoundingBoxAscent), baseline + letters.actualBoundingBoxDescent - bottom];
          if (Math.max(above, below) > 0.5) cut.add(`${text.nodeValue!.trim().slice(0, 40)}: ${Math.max(above, below).toFixed(1)} px`);
        }
      }
    }
    return [...cut];
  });

/** Shows the page in light or dark, and the pages after it, as if its button in the header was pressed. A dialog may be in the way of that button. */
export async function showIn(page: Page, mode: "light" | "dark") {
  await page.evaluate(async (mode) => {
    localStorage.setItem("mode", mode);
    document.documentElement.classList.toggle("dark", mode === "dark");
    // A button's own color fades and its letters change at once, so for a moment they can't be read.
    await Promise.allSettled(document.getAnimations().map((each) => each instanceof CSSTransition && each.finished));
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
 * Signs in with the practice server, as one of its people: "Rina" or "Dimas", who are mentors, "Wulan", who is a student,
 * or "Admin Sari", who is a student too. Ends on the catalog, or on
 * `next`. Only the copies for building and testing have these people.
 */
export async function signIn(page: Page, name: string, next = "/") {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("button", { name: `Account menu for ${name}` })).toBeVisible();
}

/** Signs in as someone the practice server hasn't heard of, so they are new here: a student who wrote nothing. */
export async function signInAsNew(page: Page, name: string) {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByLabel("Another name").fill(name);
  await page.getByRole("button", { name: "Sign in with this name" }).click();
  await expect(page.getByRole("button", { name: `Account menu for ${name}` })).toBeVisible();
}

/** Asks or changes the database of the site that is tested. */
export const run = (text: string) => sql(inTestStack ? testStack : devStack, version, text);
/** What an admin does for a member. It counts from their next page on. */
export const giveRole = (name: string, role: "student" | "mentor") => run(`UPDATE members SET role = '${role}' WHERE name = '${name}'`);

/** Opens the account menu. A press before the page's script is ready does nothing, and on a busy PC a test is that fast. */
export async function openAccountMenu(page: Page) {
  // Not by its role: an open menu hides the rest of the page. And not by the menu: one that is closing can still be seen.
  const button = page.locator('[aria-label^="Account menu for "]');
  await expect(async () => {
    if ((await button.getAttribute("aria-expanded")) !== "true") await button.click({ timeout: 1_000 });
    await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}

/** As on a slow phone: the page can be seen and typed in, and its script comes later. Gives what lets the script in. */
export async function lateScript(page: Page, path: string, { slowReact = false } = {}) {
  // React's own next steps come through a MessageChannel. Nothing may count on them being sooner than a timer.
  if (slowReact)
    await page.addInitScript(() => {
      const real = MessagePort.prototype.postMessage;
      MessagePort.prototype.postMessage = function (this: MessagePort, ...sent: unknown[]) {
        setTimeout(() => (real as (...all: unknown[]) => void).apply(this, sent), 20);
      } as typeof real;
    });
  let letIn = () => {};
  const waiting = new Promise<void>((resolve) => (letIn = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await waiting;
    await route.continue();
  });
  await page.goto(path, { waitUntil: "commit" });
  return async () => {
    letIn();
    await page.waitForLoadState("networkidle");
    await page.unroute(/\/_next\/static\/.*\.js/);
  };
}
