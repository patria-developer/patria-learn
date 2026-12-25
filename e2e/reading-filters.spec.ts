/** The catalog's filters and orders, on the content of sample-data.sql and Intro to Git. */
import { expect, test, type Page } from "@playwright/test";
import { courseId, isSound, topicId, watchErrors } from "./helpers";

test.describe.configure({ mode: "parallel" });
const errors = watchErrors();

const choices = (page: Page, filter: "Topics" | "Levels" | "Order") => page.getByRole("navigation", { name: filter }).getByRole("link");
const choice = (page: Page, filter: "Topics" | "Levels" | "Order", name: string) => choices(page, filter).filter({ hasText: new RegExp(`^${name}\\s*\\d*$`) });
/** Level and order are lists that open: a press on what looks like a select, then on the choice. */
const opener = (page: Page, filter: "Levels" | "Order") => page.locator("details").filter({ has: page.locator(`nav[aria-label="${filter}"]`) }).locator("summary");
const pick = async (page: Page, filter: "Levels" | "Order", name: string) => {
  await opener(page, filter).click();
  await choice(page, filter, name).click();
};
/** Also the choices in a closed list. */
const chosen = (page: Page) =>
  page
    .locator('nav[aria-label="Topics"] a[aria-current=page], nav[aria-label="Levels"] a[aria-current=page], nav[aria-label="Order"] a[aria-current=page]')
    .allTextContents()
    .then((all) => all.map((text) => text.replace(/\d+$/, "")));
const titles = (page: Page) => page.locator("article:visible h3").allTextContents();
const all = (page: Page, filter: "Topics" | "Levels") => page.locator(`nav[aria-label="${filter}"] a`).all();
const asks = (page: Page, query: Record<string, string>) => expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams)).toEqual(query);

test("each choice says how many courses it shows", async ({ page }) => {
  // 48 pages. The server of `bun run dev` needs longer than the default.
  test.slow();
  for (const start of ["/", "/?q=git", "/?level=beginner", `/?topic=${topicId("Backend")}`]) {
    await page.goto(start);
    const links = [...(await all(page, "Topics")), ...(await all(page, "Levels"))];
    const said = await Promise.all(links.map(async (link) => ({ href: (await link.getAttribute("href"))!, count: Number(/\d+$/.exec((await link.textContent())!)![0]) })));
    expect(said.length).toBe(8 + 4);
    for (const { href, count } of said) {
      const answer = (await (await page.request.get(href)).text()).replaceAll("<!-- -->", "");
      // With nothing asked there are shelves, and the number stands behind "All topics". Otherwise the list's heading says it.
      const courses = count === 1 ? "course" : "courses";
      const shown =
        href === "/"
          ? new RegExp(`All topics<span[^>]*>${count}</span>`)
          : count
            ? new RegExp(`>${count} (?:\\w+ )?${courses}(?: in [^<]+?)?(?: for “[^<]*”)?</h2>`)
            : /No course or lesson matches|No [^<]*courses yet\.|Nobody has written a/;
      expect(answer, `${start} then ${href} says ${count}`).toMatch(shown);
    }
  }
});

test("a topic, a level, an order and a search go together, and one link clears what narrows the topic", async ({ page }) => {
  const other = String(topicId("Other"));
  await page.goto("/?page=2");
  await choice(page, "Topics", "Other").click();
  await asks(page, { topic: other });
  await page.getByRole("link", { name: "Page 2" }).click();
  await asks(page, { topic: other, page: "2" });
  // Another choice starts at the first page.
  await pick(page, "Levels", "Beginner");
  await asks(page, { topic: other, level: "beginner" });
  await expect(page).toHaveTitle("Beginner Other courses · Patria Learn");
  await pick(page, "Order", "Title, A to Z");
  await asks(page, { topic: other, level: "beginner", sort: "title" });
  await page.getByRole("searchbox", { name: "Search courses and lessons" }).fill("e");
  await page.getByRole("searchbox", { name: "Search courses and lessons" }).press("Enter");
  await asks(page, { topic: other, level: "beginner", sort: "title", q: "e" });
  await expect.poll(() => chosen(page)).toEqual(["Other", "Beginner", "Title, A to Z"]);
  await isSound(page, errors);
  await page.getByRole("link", { name: "Show all Other courses" }).click();
  await asks(page, { topic: other, sort: "title" });
  await expect(page.getByRole("link", { name: /^Show all/ })).toHaveCount(0);
  await pick(page, "Order", "Newest first");
  await asks(page, { topic: other });
  await choice(page, "Topics", "All topics").click();
  await asks(page, {});
});

test("a list that is narrowed leads back to every course", async ({ page }) => {
  for (const path of ["/?q=git", "/?level=beginner"]) {
    await page.goto(path);
    await page.getByRole("link", { name: "Show all courses", exact: true }).click();
    await asks(page, {});
  }
  // A topic alone is left with "All topics".
  await page.goto(`/?topic=${topicId("Backend")}`);
  await expect(page.getByRole("link", { name: /^Show all/ })).toHaveCount(0);
});

test("courses come in the order that was picked", async ({ page }) => {
  await page.goto("/?sort=title");
  const byTitle = await titles(page);
  expect(byTitle.length).toBe(12);
  expect(byTitle).toEqual([...byTitle].sort((a, b) => a.localeCompare(b, "en", { ignorePunctuation: true })));
  await pick(page, "Order", "Shortest first");
  await asks(page, { sort: "short" });
  const lessons = (await page.locator("article:visible").allTextContents()).map((text) => Number(/(\d+) lessons?$/.exec(text)?.[1] ?? Infinity));
  expect(lessons).toEqual([...lessons].sort((a, b) => a - b));
  expect(lessons[0]).toBeGreaterThan(0);
  // A search has an order of its own.
  await page.goto("/?q=git");
  expect(await chosen(page)).toEqual(["All topics", "All levels", "Closest first"]);
  await pick(page, "Order", "Newest first");
  await asks(page, { q: "git", sort: "newest" });
  await expect.poll(() => chosen(page)).toEqual(["All topics", "All levels", "Newest first"]);
});

test("a level that doesn't exist is not found, and an order that doesn't exist is the usual one", async ({ page, request }) => {
  for (const level of ["expert", "Beginner", "", "beginner%00"]) expect((await request.get(`/?level=${level}`)).status(), level).toBe(404);
  await page.goto("/?sort=oldest");
  expect(await chosen(page)).toContain("Newest first");
  await page.goto("/");
  const usual = await titles(page);
  await page.goto("/?sort=newest&level=beginner&level=expert");
  expect(await chosen(page)).toEqual(expect.arrayContaining(["Newest first", "Beginner"]));
  expect(usual).toEqual(expect.arrayContaining((await titles(page)).slice(0, 3)));
});

test("a filtered list has one address for search engines, without the search and the order", async ({ request }) => {
  const topic = topicId("Other");
  const canonical = async (path: string) => new URL(/<link rel="canonical" href="([^"]*)"/.exec(await (await request.get(path)).text())![1]!.replaceAll("&amp;", "&")).search;
  expect(await canonical(`/?level=beginner&topic=${topic}`)).toBe(`?topic=${topic}&level=beginner`);
  expect(await canonical(`/?sort=title&topic=${topic}&page=2`)).toBe(`?topic=${topic}`);
  expect(await canonical("/?sort=short&q=git&level=beginner")).toBe("?level=beginner");
});

test("filtering and sorting work without the page's script", async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ baseURL, javaScriptEnabled: false })).newPage();
  await page.goto("/");
  await pick(page, "Levels", "Advanced");
  await pick(page, "Order", "Title, A to Z");
  await page.getByRole("searchbox").fill("a");
  await page.getByRole("searchbox").press("Enter");
  await asks(page, { level: "advanced", sort: "title", q: "a" });
  await page.context().close();
});

test("level and order stand beside the topics where there is room, and under them where there isn't", async ({ page }) => {
  for (const [width, beside] of [[2048, true], [1280, true], [768, false], [390, false], [320, false]] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/?level=beginner");
    const topics = (await page.getByRole("navigation", { name: "Topics" }).boundingBox())!;
    const level = (await opener(page, "Levels").boundingBox())!;
    expect(beside ? level.y < topics.y + topics.height : level.y >= topics.y + topics.height, `${width}`).toBe(true);
    // Covers and rows are a choice only where there is room for both.
    await expect(page.getByRole("group", { name: "Show as" }), `${width}`).toBeVisible({ visible: width > 640 });
    await isSound(page, errors);
    // An open list stays on the screen.
    for (const filter of ["Levels", "Order"] as const) {
      await opener(page, filter).click();
      const list = (await page.getByRole("navigation", { name: filter }).boundingBox())!;
      expect(list.x, `${filter} at ${width}`).toBeGreaterThanOrEqual(0);
      expect(list.x + list.width, `${filter} at ${width}`).toBeLessThanOrEqual(width);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("navigation", { name: filter })).toBeHidden();
    }
  }
});

test("the topics stay at the top while the list scrolls", async ({ page }) => {
  await page.goto("/");
  await page.locator("article:visible").last().scrollIntoViewIfNeeded();
  await expect(page.getByRole("navigation", { name: "Topics" })).toBeInViewport({ ratio: 1 });
});

test("covers or rows are remembered in the browser", async ({ page }) => {
  await page.goto("/");
  const cover = page.getByRole("button", { name: "Covers" });
  const list = page.getByRole("button", { name: "List" });
  const first = page.locator("article:visible").first();
  await expect(cover).toHaveAttribute("aria-pressed", "true");
  const tall = (await first.boundingBox())!.height;
  await list.click();
  await expect(list).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await first.boundingBox())!.height).toBeLessThan(tall / 2);
  await isSound(page, errors);
  await page.reload();
  await expect(list).toHaveAttribute("aria-pressed", "true");
  expect((await first.boundingBox())!.height).toBeLessThan(tall / 2);
  // Also after moving to another list without loading the page.
  await choice(page, "Topics", "Frontend").click();
  await asks(page, { topic: String(topicId("Frontend")) });
  expect((await page.locator("article:visible").first().boundingBox())!.height).toBeLessThan(tall / 2);
  await cover.click();
  await expect.poll(async () => (await page.locator("article:visible").first().boundingBox())!.height).toBeGreaterThan(tall / 2);
});

test("a wide screen is used from edge to edge", async ({ page }) => {
  await page.setViewportSize({ width: 2048, height: 1000 });
  await page.goto("/?sort=title");
  const box = async (css: string, at = 0) => (await page.locator(css).nth(at).boundingBox())!;
  const [first, sixth, seventh] = [await box("article"), await box("article", 5), await box("article", 6)];
  expect([sixth.y, seventh.x]).toEqual([first.y, first.x]);
  // The margin is 3rem at most.
  expect(first.x).toBeLessThanOrEqual(48);
  expect(2048 - sixth.x - sixth.width).toBeLessThanOrEqual(48);
  // The header's own margin, which grows with the screen up to 48 px.
  expect((await box("header a")).x).toBe(48);
  expect((await box("footer")).height).toBeLessThan(64);
});

test("the lessons stand beside the course, and below it on a phone", async ({ page }) => {
  await page.goto(`/courses/${courseId("A very long title that keeps going to see what a card, a page header and a breadcrumb do with it, including a word like Pneumonoultramicroscopicsilicovolcanoconiosisantidisestablishmentarianism")}`);
  const start = page.getByRole("link", { name: "Start reading" });
  const list = page.getByRole("navigation", { name: "Lessons" });
  const [button, lessons] = [(await start.boundingBox())!, (await list.boundingBox())!];
  expect(button.x + button.width).toBeLessThan(lessons.x);
  // 100 lessons further down the button is still there, also when the title is as tall as the screen.
  await page.setViewportSize({ width: 1280, height: 500 });
  await list.getByRole("link").last().scrollIntoViewIfNeeded();
  await start.focus();
  await expect(start).toBeInViewport({ ratio: 1 });
  await expect(list.getByRole("link").last()).toBeInViewport();
  await isSound(page, errors);
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await list.boundingBox())!.y).toBeGreaterThan((await start.boundingBox())!.y);
  // A number of three digits stays on one line.
  expect(await list.getByText("100", { exact: true }).evaluate((number) => number.getClientRects().length + Math.round(number.getBoundingClientRect().height / parseFloat(getComputedStyle(number).lineHeight)))).toBe(2);
});
