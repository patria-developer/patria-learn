/** Many topics, many lessons and long texts, on the longest course of sample-data.sql and the kit's previews. */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { courseId, isSound, lessonId, topicId, watchErrors } from "./helpers";

test.describe.configure({ mode: "parallel" });
const errors = watchErrors();

const phone = { width: 390, height: 844 };
const long = "A very long title that keeps going to see what a card, a page header and a breadcrumb do with it, including a word like Pneumonoultramicroscopicsilicovolcanoconiosisantidisestablishmentarianism";
const lessonPage = (lesson: string) => `/courses/${courseId(long)}/${lessonId(long, lesson)}`;
const lessons = (page: Page) => page.locator('nav[aria-label="Lessons"]:visible');
const current = (list: Locator) => list.locator('[aria-current="page"]');

/** All of the link is inside the box that scrolls it, and on the screen. */
const seen = (link: Locator) =>
  link.evaluate((element) => {
    const at = element.getBoundingClientRect();
    const boxes = [new DOMRect(0, 0, innerWidth, innerHeight)];
    for (let box = element.parentElement; box; box = box.parentElement) if (/auto|scroll/.test(getComputedStyle(box).overflowX + getComputedStyle(box).overflowY)) boxes.push(box.getBoundingClientRect());
    return boxes.every((box) => at.left >= box.left - 1 && at.right <= box.right + 1 && at.top >= box.top - 1 && at.bottom <= box.bottom + 1);
  });
/** Two things side by side in one row. */
/**
 * How far the middles of two things are apart in height, in px. In one row it is under 2.
 * Both are measured in one visit to the page: between two, a page that is still loading can move what is on it.
 */
const apartInHeight = async (one: Locator, other: Locator) =>
  one.evaluate((a, b) => {
    const [first, second] = [a.getBoundingClientRect(), b!.getBoundingClientRect()];
    return Math.abs(first.y + first.height / 2 - second.y - second.height / 2);
  }, await other.elementHandle());

test("on a phone the topics are one row to swipe, which shows that there is more", async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto("/");
  const topics = page.getByRole("navigation", { name: "Topics" });
  const [first, last] = [topics.getByRole("link").first(), topics.getByRole("link").last()];
  expect(await apartInHeight(first, last)).toBeLessThan(2);
  expect(await seen(last)).toBe(false);
  const row = topics.locator("[data-more]");
  await expect(row).toHaveCSS("mask-image", /linear-gradient/);
  await isSound(page, errors);

  await row.evaluate((box) => box.scrollTo(box.scrollWidth, 0));
  await expect(row).toHaveCount(0);
  expect(await seen(last)).toBe(true);

  // On the page of a topic far to the right, that topic is in sight, and the page itself didn't move.
  await page.goto(`/?topic=${topicId("Other")}`);
  await expect.poll(() => seen(current(topics))).toBe(true);
  expect(await page.evaluate(() => scrollY + scrollX)).toBe(0);
});

test("on a phone the row of topics follows the chosen one, also with Back", async ({ page }) => {
  // Here a topic in the middle is out of sight at both ends of the row.
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const topics = page.getByRole("navigation", { name: "Topics" });
  for (const name of ["Design", "Other"]) {
    await topics.getByRole("link", { name }).click();
    await expect(current(topics)).toHaveText(new RegExp(`^${name}\\d*$`));
    await expect.poll(() => seen(current(topics)), { message: name }).toBe(true);
  }
  for (const name of ["Design", "All topics"]) {
    await page.goBack();
    await expect(current(topics)).toHaveText(new RegExp(`^${name}\\d*$`));
    await expect.poll(() => seen(current(topics)), { message: name }).toBe(true);
  }
});

test("the fade never covers the chosen topic, or the one a keyboard is at", async ({ page }) => {
  // At this width Design would open under it.
  await page.setViewportSize({ width: 412, height: 844 });
  await page.goto(`/?topic=${topicId("Design")}`);
  const topics = page.getByRole("navigation", { name: "Topics" });
  const row = topics.locator("[data-more]");
  await expect(row).toHaveCSS("mask-image", /linear-gradient/);
  const room = async () => (await row.evaluate((box) => box.getBoundingClientRect().right)) - (await current(topics).evaluate((link) => link.getBoundingClientRect().right));
  await expect.poll(room).toBeGreaterThanOrEqual(56);
  // Nor with larger letters, set in the browser.
  await page.addStyleTag({ content: "html { font-size: 24px }" });
  await expect(row).toHaveCSS("mask-image", /56px/);

  await page.goto("/");
  await expect(row).toHaveCSS("mask-image", /linear-gradient/);
  await page.keyboard.press("Tab");
  while (!(await topics.locator(":focus").count())) await page.keyboard.press("Tab");
  await expect(row).toHaveCSS("mask-image", "none");
});

test("the row of topics also opens at the chosen one once a phone is turned upright", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  // The page's script has to run before the turn.
  await page.goto(`/?topic=${topicId("Other")}`, { waitUntil: "networkidle" });
  const topics = page.getByRole("navigation", { name: "Topics" });
  await expect(topics.locator("[data-more]")).toHaveCount(0);
  await page.setViewportSize(phone);
  await expect.poll(() => seen(current(topics))).toBe(true);
});

test("a chosen topic wider than the row shows its first letters", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/kit");
  const topics = page.locator("#quick-filter .light nav").last();
  const start = () => current(topics).evaluate((link) => link.getBoundingClientRect().left - link.closest("ul")!.parentElement!.getBoundingClientRect().left);
  await expect.poll(start).toBeLessThan(5);
  expect(await start()).toBeGreaterThanOrEqual(-0.5);
  expect(await current(topics).evaluate((link) => link.getBoundingClientRect().width - link.closest("ul")!.parentElement!.getBoundingClientRect().width)).toBeGreaterThan(0);
});

test("on a wide screen every topic is in sight", async ({ page }) => {
  await page.goto("/kit");
  const topics = page.locator("#quick-filter .light nav").last();
  await topics.scrollIntoViewIfNeeded();
  await expect(topics.getByRole("link")).toHaveCount(40);
  expect(await topics.evaluate((nav) => [...nav.querySelectorAll("*")].some((box) => box.scrollWidth > box.clientWidth + 1 && getComputedStyle(box).display !== "inline"))).toBe(false);
  // First narrow, so that the script has surely run.
  await page.setViewportSize(phone);
  await expect(topics.locator("[data-more]")).toHaveCount(1);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(topics.locator("[data-more]")).toHaveCount(0);
});

test("a card keeps its shape, however long its texts are", async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto("/kit");
  const card = page.locator("#course-card .light article").nth(1);
  const lines = (text: Locator) => text.evaluate((element) => Math.round(element.clientHeight / parseFloat(getComputedStyle(element).lineHeight)));
  /** The author's name gives way: one line, cut off, and nothing beside it does. */
  const onlyTheName = async (card: Locator) => {
    const name = card.locator("bdi").filter({ hasText: "Raden" });
    expect(await lines(name)).toBe(1);
    expect(await name.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
    const count = card.getByText(/^\d+ lessons?$/);
    await expect(count).toBeVisible();
    expect(await count.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  };
  expect(await lines(card.getByRole("heading"))).toBe(2);
  // Cut off for the eye only: a screen reader still gets all of it.
  await expect(card.getByRole("link", { name: /^Working with other people on GitHub .*unbreakable/ })).toBeVisible();
  const level = card.getByText("Intermediate");
  expect(await apartInHeight(card.getByText("Communication for teams"), level)).toBeLessThan(2);
  expect(await level.evaluate((element) => element.getBoundingClientRect().right <= element.closest("article")!.getBoundingClientRect().right)).toBe(true);
  await onlyTheName(card);

  // The longest course in the catalog, on the narrowest phone.
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?q=pneumono");
  const real = page.locator("article");
  expect(await lines(real.getByRole("heading"))).toBe(2);
  await expect(real.getByText("100 lessons")).toBeVisible();
  await onlyTheName(real);
});

test("in a course of 100 lessons the list stays next to the page, at the lesson it shows", async ({ page }) => {
  await page.goto(lessonPage("Step 90 of many"));
  await expect(current(lessons(page))).toHaveText(/^90/);
  await expect.poll(() => seen(current(lessons(page)))).toBe(true);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  // The list doesn't make a short lesson's page longer than the screen.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);
  await isSound(page, errors);
  // Far down in a long lesson it is still there.
  await page.addStyleTag({ content: "main { min-height: 5000px }" });
  await page.evaluate(() => scrollTo({ top: 3000, behavior: "instant" }));
  expect(await seen(current(lessons(page)))).toBe(true);

  await page.getByRole("link", { name: "Next: Step 91 of many" }).click();
  await expect(current(lessons(page))).toHaveText(/^91/);
  await expect.poll(() => seen(current(lessons(page)))).toBe(true);

  // Around the last one that fits on the screen, and at the very end. First in a short lesson, then in a long one.
  for (const length of ["short", "long"]) {
    if (length === "long")
      await page.addInitScript(() => {
        const tall = new CSSStyleSheet();
        tall.replaceSync("main { min-height: 5000px }");
        document.adoptedStyleSheets = [tall];
      });
    for (const step of [11, 12, 13, 14, 100]) {
      await page.goto(lessonPage(`Step ${step} of many`));
      await expect.poll(() => seen(current(lessons(page))), { message: `lesson ${step}, ${length}` }).toBe(true);
    }
  }
  // At the first lessons it opens at its start.
  await page.goto(lessonPage("Step 2 of many"));
  await expect(current(lessons(page))).toHaveText(/^2/);
  expect(await seen(lessons(page).getByRole("link").first())).toBe(true);
});

test("by keyboard, the ring around a lesson is never cut off by the edge of the list", async ({ page }) => {
  await page.goto(lessonPage("Step 50 of many"));
  await expect.poll(() => seen(current(lessons(page)))).toBe(true);
  await current(lessons(page)).focus();
  const room: number[] = [];
  for (let press = 0; press < 25; press++) {
    await page.keyboard.press("Tab");
    room.push(await page.evaluate(() => {
      const link = document.activeElement!.getBoundingClientRect();
      const box = document.activeElement!.closest("nav > :last-child")!.getBoundingClientRect();
      return Math.min(link.top - box.top, box.bottom - link.bottom);
    }));
  }
  expect(Math.min(...room)).toBeGreaterThanOrEqual(4);
});

test("the list beside the page also opens at the lesson once a screen is turned, but not over what a reader scrolled to", async ({ page }) => {
  const [upright, turned] = [{ width: 700, height: 1000 }, { width: 1100, height: 700 }];
  await page.setViewportSize(upright);
  // The page's script has to run before the turn.
  await page.goto(lessonPage("Step 90 of many"), { waitUntil: "networkidle" });
  await expect(lessons(page)).toHaveCount(0);
  await page.setViewportSize(turned);
  await expect.poll(() => seen(current(lessons(page)))).toBe(true);

  const box = lessons(page).locator("> :last-child");
  await box.evaluate((element) => element.scrollTo(0, 1500));
  // Two frames each time, so that the script has noticed, and a box that moves has moved.
  const noticed = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.setViewportSize(upright);
  await expect(lessons(page)).toHaveCount(0);
  await noticed();
  await page.setViewportSize(turned);
  await expect(lessons(page)).toHaveCount(1);
  await noticed();
  expect(await box.evaluate((element) => element.scrollTop)).toBe(1500);
});

test("on a phone the list opens at the lesson, and stays where a reader leaves it", async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto(lessonPage("Step 90 of many"));
  const open = page.getByRole("button", { name: /^Lesson 90 of 100/ });
  const close = page.getByRole("button", { name: "Close" });
  await open.click();
  await expect.poll(() => seen(current(lessons(page)))).toBe(true);
  // The page goes on below the list.
  expect((await lessons(page).boundingBox())!.height).toBeLessThan(phone.height * 0.75);
  await lessons(page).getByRole("link", { name: "Step 40 of many" }).scrollIntoViewIfNeeded();
  await close.click();
  await expect(lessons(page)).toHaveCount(0);
  await open.click();
  await expect.poll(() => seen(lessons(page).getByRole("link", { name: "Step 40 of many" }))).toBe(true);
});
