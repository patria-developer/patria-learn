/** A course with 30 chapters and 100 lessons, the most one can have: its author still finds things, and the page stays quick. */
import { expect, test, type Page } from "@playwright/test";
import { devStack, sql, testStack } from "../scripts/lib/stack";
import { inTestStack, signIn, version, watchErrors } from "./helpers";

const run = (text: string) => sql(inTestStack ? testStack : devStack, version, text);
const mark = `e2e-${Math.random().toString(36).slice(2, 8)}`;
test.afterAll(() => {
  run(`DELETE FROM courses WHERE title LIKE '%${mark}%'`);
});
test.describe.configure({ timeout: 90_000 });
const errors = watchErrors();

/** A draft of Rina's, made in the database, because typing 100 lessons takes a while. */
function course(chapters: number, lessons: number) {
  return Number(
    run(`WITH c AS (INSERT INTO courses (title, description, level, topic_id, author_id, author_name) SELECT 'Long ${mark}', 'Many steps.', 'Beginner', (SELECT min(id) FROM topics), id, name FROM members WHERE name = 'Rina' RETURNING id),
      h AS (INSERT INTO chapters (course_id, title, position) SELECT id, 'Part ' || n, n FROM c, generate_series(1, ${chapters}) n RETURNING id, position),
      l AS (INSERT INTO lessons (chapter_id, title, position, body, empty) SELECT h.id, 'Step ' || n, n, '{"type":"doc","content":[]}', true FROM h, generate_series(1, ${lessons}) n WHERE (n - 1) % ${chapters} + 1 = h.position)
      SELECT id FROM c`),
  );
}
const part = (page: Page, number: number) => page.getByRole("button", { name: new RegExp(`^${number}\\. Part ${number}( ·|$)`) });
const folds = (page: Page) => page.locator("h3 button[aria-expanded]").evaluateAll((all) => all.map((one) => one.getAttribute("aria-expanded") === "true"));
const lessonsOf = (id: number, chapter: number) =>
  run(`SELECT string_agg(l.title, ', ' ORDER BY l.position) FROM lessons l JOIN chapters h ON h.id = l.chapter_id WHERE h.course_id = ${id} AND h.title = 'Part ${chapter}'`);
const saved = (page: Page) => expect(page.locator("[data-form-bar]")).toContainText("Saved", { timeout: 20_000 });

test.beforeEach(async ({ page }) => signIn(page, "Rina"));
test.afterEach(() => expect(errors).toEqual([]));

test("chapters fold, so the rest of the page is near, and stay folded after a visit to a lesson", async ({ page }) => {
  const id = course(30, 100);
  await page.goto(`/my-courses/${id}`);
  const top = () => page.getByRole("textbox", { name: "Title", exact: true }).evaluate((field) => field.getBoundingClientRect().top + scrollY);
  const before = await top();
  await page.getByRole("button", { name: "Fold all chapters" }).click();
  expect(await folds(page)).toEqual(Array(30).fill(false));
  await expect(part(page, 1)).toHaveText("1. Part 1 · 4 lessons");
  expect(await top()).toBeLessThan(before / 3);

  await part(page, 7).click();
  await page.getByRole("link", { name: "Step 37", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Lesson title" })).toHaveValue("Step 37");
  await page.getByRole("link", { name: "Back to the course" }).click();
  await expect(page.getByRole("link", { name: "Step 37", exact: true })).toBeVisible();
  expect(await folds(page)).toEqual(Array.from({ length: 30 }, (_, index) => index === 6));

  await page.getByRole("button", { name: "Fold all chapters" }).click();
  await page.getByRole("button", { name: "Unfold all chapters" }).click();
  expect(await folds(page)).toEqual(Array(30).fill(true));
});

test("a lesson goes to the end of a folded chapter it is dropped on, and that one opens", async ({ page }) => {
  const id = course(30, 100);
  await page.goto(`/my-courses/${id}`);
  await page.getByRole("button", { name: "Fold all chapters" }).click();
  await part(page, 1).click();
  // Both on the screen, with the bar at the bottom out of the way.
  await part(page, 1).evaluate((title) => title.scrollIntoView({ block: "start", behavior: "instant" }));
  const from = (await page.getByRole("button", { name: "Drag lesson “Step 31”" }).boundingBox())!;
  const to = (await part(page, 3).boundingBox())!;
  await page.mouse.move(from.x + 15, from.y + 15);
  await page.mouse.down();
  await page.mouse.move(from.x + 25, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(from.x + 25, to.y + to.height / 2, { steps: 6 });
  // The line that says where it would land.
  await expect(page.getByRole("list", { name: "Chapters" }).locator("> li").nth(2).locator("[data-drop]:visible")).toHaveCount(1);
  await page.mouse.up();
  await expect(part(page, 3)).toHaveAttribute("aria-expanded", "true");
  await expect(part(page, 2)).toHaveAttribute("aria-expanded", "false");
  await expect.poll(() => lessonsOf(id, 3), { timeout: 20_000 }).toBe("Step 3, Step 33, Step 63, Step 93, Step 31");
  expect(lessonsOf(id, 1)).toBe("Step 1, Step 61, Step 91");
});

test("it also goes to the end when the page scrolls up on the way", async ({ page }) => {
  const id = course(30, 100);
  await page.goto(`/my-courses/${id}`);
  await page.getByRole("button", { name: "Fold all chapters" }).click();
  await part(page, 30).click();
  const handle = page.getByRole("button", { name: "Drag lesson “Step 60”" });
  await handle.scrollIntoViewIfNeeded();
  const from = (await handle.boundingBox())!;
  await page.mouse.move(from.x + 15, from.y + 15);
  await page.mouse.down();
  await page.mouse.move(from.x + 25, 12, { steps: 8 });
  // Held at the top edge until the third chapter comes by, and then over that one until the page stands still.
  const third = async () => (await part(page, 3).boundingBox())!;
  await expect.poll(async () => (await third()).y, { timeout: 30_000, intervals: [30] }).toBeGreaterThan(80);
  await expect(async () => {
    const { y, height } = await third();
    await page.mouse.move(from.x + 25, y + height / 2, { steps: 2 });
    await page.waitForTimeout(150);
    expect((await third()).y).toBe(y);
  }).toPass({ timeout: 10_000 });
  await page.mouse.up();
  await expect(page.getByRole("status").filter({ hasText: "Moved" })).toHaveText("Moved lesson “Step 60” to position 5 of 5 in chapter “Part 3”.");
  await expect.poll(() => lessonsOf(id, 3), { timeout: 20_000 }).toBe("Step 3, Step 33, Step 63, Step 93, Step 60");
});

test("without a mouse, a folded chapter opens for the lesson that goes into it", async ({ page }) => {
  const id = course(3, 6);
  await page.goto(`/my-courses/${id}`);
  for (const number of [2, 3]) await part(page, number).click();
  // Held by the keyboard: it opens the chapter it is over, and only that one.
  await page.getByRole("button", { name: "Drag lesson “Step 4”" }).press("Space");
  await page.keyboard.press("ArrowDown");
  expect(await folds(page)).toEqual([true, true, false]);
  await page.keyboard.press("Escape");
  expect(await folds(page)).toEqual([true, false, false]);
  // From the menu, and the focus goes along.
  await page.getByRole("button", { name: "Options for lesson “Step 4”" }).click();
  await page.getByRole("menuitem", { name: "Move down" }).click();
  await expect(page.getByRole("button", { name: "Options for lesson “Step 4”" })).toBeFocused();
  expect(await folds(page)).toEqual([true, true, false]);
  await expect.poll(() => lessonsOf(id, 2), { timeout: 20_000 }).toBe("Step 4, Step 2, Step 5");
});

test("a title that is half typed is still there after folding", async ({ page }) => {
  // What is typed before the page's script has started gets lost, and a test is that fast.
  await page.goto(`/my-courses/${course(2, 2)}`, { waitUntil: "networkidle" });
  const field = page.getByRole("textbox", { name: "New lesson in chapter “Part 1”" });
  await field.fill("Not added");
  await part(page, 1).click();
  await expect(field).toBeHidden();
  // The bar says that a title isn't added, and this is the only sign of where it is.
  await expect(part(page, 1)).toHaveText("1. Part 1 · 1 lesson · a title isn't added yet");
  await expect(part(page, 2)).toHaveText("2. Part 2");
  await part(page, 1).click();
  await expect(field).toHaveValue("Not added");
  // Added, so the page has nothing to ask about.
  await field.press("Enter");
  await saved(page);
  await part(page, 1).click();
  await expect(part(page, 1)).toHaveText("1. Part 1 · 2 lessons");
});

test("a new chapter that is folded before it is saved is still folded after a visit to a lesson", async ({ page }) => {
  const id = course(1, 1);
  // Published, so nothing is saved before the button is pressed.
  run(`UPDATE lessons SET empty = false, body = '{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Words."}]}]}' WHERE chapter_id IN (SELECT id FROM chapters WHERE course_id = ${id})`);
  run(`UPDATE courses SET status = 'published', published_at = now() WHERE id = ${id}`);
  await page.goto(`/my-courses/${id}`, { waitUntil: "networkidle" });
  await page.getByRole("textbox", { name: "New chapter" }).fill("Part 2");
  await page.getByRole("button", { name: "Add chapter" }).click();
  await part(page, 2).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await saved(page);
  await page.getByRole("link", { name: "Step 1", exact: true }).click();
  await page.getByRole("link", { name: "Back to the course" }).click();
  await expect(part(page, 2)).toBeVisible();
  expect(await folds(page)).toEqual([true, false]);
});

test("pressing a handle next to the bar at the bottom doesn't move the page", async ({ page }) => {
  await page.goto(`/my-courses/${course(3, 12)}`, { waitUntil: "networkidle" });
  const field = page.getByRole("textbox", { name: "New lesson in chapter “Part 1”" });
  await field.pressSequentially("a");
  const handle = page.getByRole("button", { name: "Drag lesson “Step 6”" });
  // Half of it is under the bar.
  await handle.evaluate((element) => {
    const bar = document.querySelector("[data-form-bar]")!.getBoundingClientRect();
    const { top, height } = element.getBoundingClientRect();
    scrollBy({ top: top + height / 2 - bar.top, behavior: "instant" });
  });
  const box = (await handle.boundingBox())!;
  const before = await page.evaluate(() => scrollY);
  await page.mouse.move(box.x + box.width / 2, box.y + 6);
  await page.mouse.down();
  await expect(field).not.toBeFocused();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => scrollY)).toBe(before);
  await page.mouse.up();
});

test("the button that folds a chapter is big enough for a finger", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/kit");
  const heights = await page.locator("h3 button[aria-expanded]").evaluateAll((all) => all.map((one) => one.getBoundingClientRect().height));
  expect(heights.length).toBeGreaterThan(0);
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
  await context.close();
});

test("a course with 100 lessons reacts about as fast as one with a single lesson", async ({ page }) => {
  const client = await page.context().newCDPSession(page);
  /** How long one press takes until it can be seen, on a computer four times slower. The middle one of seven. */
  const wait = async (keys: string[]) => {
    const times = () => page.evaluate(() => (window as unknown as { times: number[] }).times);
    await page.evaluate(() => void ((window as unknown as { times: number[] }).times = []));
    for (const [index, key] of keys.entries()) {
      await page.keyboard.press(key);
      await expect.poll(async () => (await times()).length, { intervals: [30] }).toBe(index + 1);
    }
    return (await times()).sort((a, b) => a - b)[3]!;
  };
  const measured: { typing: number; folding: number }[] = [];
  for (const id of [course(1, 1), course(30, 100)]) {
    await page.goto(`/my-courses/${id}`, { waitUntil: "networkidle" });
    await page.evaluate(() =>
      addEventListener(
        "keydown",
        ({ timeStamp }) => requestAnimationFrame(() => setTimeout(() => (window as unknown as { times: number[] }).times.push(performance.now() - timeStamp))),
        { capture: true },
      ),
    );
    await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.getByRole("textbox", { name: "Title", exact: true }).focus();
    const typing = await wait([..."letters"]);
    await part(page, 1).focus();
    measured.push({ typing, folding: await wait(Array(7).fill("Enter")) });
    await client.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await saved(page);
  }
  const [small, large] = measured as [(typeof measured)[0], (typeof measured)[0]];
  // When every row was drawn again for each letter, typing took 390 ms more, and folding 480 ms.
  expect(large.typing - small.typing, JSON.stringify(measured)).toBeLessThan(150);
  expect(large.folding - small.folding, JSON.stringify(measured)).toBeLessThan(250);
});
