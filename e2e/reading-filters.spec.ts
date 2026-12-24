/** The catalog's filters and orders, on the content of sample-data.sql and Intro to Git. */
import { expect, test, type Page } from "@playwright/test";
import { courseId, isSound, topicId, watchErrors } from "./helpers";

test.describe.configure({ mode: "parallel" });
const errors = watchErrors();

const choices = (page: Page, filter: "Topics" | "Levels" | "Order") => page.getByRole("navigation", { name: filter }).getByRole("link");
const choice = (page: Page, filter: "Topics" | "Levels" | "Order", name: string) => choices(page, filter).filter({ hasText: new RegExp(`^${name}\\s*\\d*$`) });
const chosen = (page: Page) => page.locator("nav:visible a[aria-current=page]").allTextContents().then((all) => all.map((text) => text.replace(/\d+$/, "")));
const titles = (page: Page) => page.locator("article h2").allTextContents();
const asks = (page: Page, query: Record<string, string>) => expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams)).toEqual(query);

test("each choice says how many courses it shows", async ({ page }) => {
  // 48 pages. The server of `bun run dev` needs longer than the default.
  test.slow();
  for (const start of ["/", "/?q=git", "/?level=beginner", `/?topic=${topicId("Backend")}`]) {
    await page.goto(start);
    const all = [...(await choices(page, "Topics").all()), ...(await choices(page, "Levels").all())];
    const said = await Promise.all(all.map(async (link) => ({ href: (await link.getAttribute("href"))!, count: Number(/\d+$/.exec((await link.textContent())!)![0]) })));
    expect(said.length).toBe(8 + 4);
    for (const { href, count } of said) {
      const answer = await (await page.request.get(href)).text();
      const shown = count ? `>${count} ${count === 1 ? "course" : "courses"}</p>` : /No (?:\w+ )+courses (?:yet|match)|Nothing matches/;
      expect(answer.replaceAll("<!-- -->", ""), `${start} then ${href} says ${count}`)[typeof shown === "string" ? "toContain" : "toMatch"](shown as string);
    }
  }
});

test("a topic, a level, an order and a search go together, and one link clears them", async ({ page }) => {
  const other = String(topicId("Other"));
  await page.goto("/?page=2");
  await choice(page, "Topics", "Other").click();
  await asks(page, { topic: other });
  await page.getByRole("link", { name: "Page 2" }).click();
  await asks(page, { topic: other, page: "2" });
  // Another choice starts at the first page.
  await choice(page, "Levels", "Beginner").click();
  await asks(page, { topic: other, level: "beginner" });
  await expect(page).toHaveTitle("Beginner Other courses · Patria Learn");
  await choice(page, "Order", "A to Z").click();
  await asks(page, { topic: other, level: "beginner", sort: "title" });
  await page.getByRole("searchbox", { name: "Search courses" }).fill("e");
  await page.getByRole("searchbox", { name: "Search courses" }).press("Enter");
  await asks(page, { topic: other, level: "beginner", sort: "title", q: "e" });
  await expect.poll(() => chosen(page)).toEqual(["Other", "Beginner", "A to Z"]);
  await isSound(page, errors);
  await page.getByRole("link", { name: "Clear search and filters" }).click();
  await asks(page, { sort: "title" });
  await expect(page.getByRole("link", { name: /^Clear/ })).toHaveCount(0);
  await choice(page, "Order", "Newest").click();
  await asks(page, {});
});

test("the link that clears says what it clears", async ({ page }) => {
  for (const [path, name] of [["/?q=git", "Clear search"], ["/?level=beginner", "Clear filters"], [`/?topic=${topicId("Backend")}`, "Clear filters"]] as const) {
    await page.goto(path);
    await page.getByRole("link", { name, exact: true }).click();
    await asks(page, {});
  }
});

test("courses come in the order that was picked", async ({ page }) => {
  await page.goto("/?sort=title");
  const byTitle = await titles(page);
  expect(byTitle.length).toBe(12);
  expect(byTitle).toEqual([...byTitle].sort((a, b) => a.localeCompare(b, "en", { ignorePunctuation: true })));
  await choice(page, "Order", "Shortest").click();
  await asks(page, { sort: "short" });
  const lessons = (await page.locator("article").allTextContents()).map((text) => Number(/(\d+) lessons?$/.exec(text)?.[1] ?? Infinity));
  expect(lessons).toEqual([...lessons].sort((a, b) => a - b));
  expect(lessons[0]).toBeGreaterThan(0);
  // A search has an order of its own.
  await page.goto("/?q=git");
  expect(await chosen(page)).toEqual(["All topics", "All levels", "Closest"]);
  await choice(page, "Order", "Newest").click();
  await asks(page, { q: "git", sort: "newest" });
  await expect.poll(() => chosen(page)).toEqual(["All topics", "All levels", "Newest"]);
});

test("a level that doesn't exist is not found, and an order that doesn't exist is the usual one", async ({ page, request }) => {
  for (const level of ["expert", "Beginner", "", "beginner%00"]) expect((await request.get(`/?level=${level}`)).status(), level).toBe(404);
  await page.goto("/?sort=oldest");
  expect(await chosen(page)).toContain("Newest");
  await page.goto("/");
  const usual = await titles(page);
  await page.goto("/?sort=newest&level=beginner&level=expert");
  expect(await chosen(page)).toEqual(expect.arrayContaining(["Newest", "Beginner"]));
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
  await choice(page, "Levels", "Advanced").click();
  await choice(page, "Order", "A to Z").click();
  await page.getByRole("searchbox").fill("a");
  await page.getByRole("searchbox").press("Enter");
  await asks(page, { level: "advanced", sort: "title", q: "a" });
  await page.context().close();
});

test("the filters stand beside the page where there is room, and above the list where there isn't", async ({ page }) => {
  for (const [width, beside] of [[2048, true], [1024, true], [1023, false], [390, false], [320, false]] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/?level=beginner");
    // Never both.
    await expect(choices(page, "Levels"), `${width}`).toHaveCount(4);
    const [filter, first] = [(await choices(page, "Levels").first().boundingBox())!, (await page.locator("article").first().boundingBox())!];
    expect(beside ? filter.x + filter.width <= first.x : filter.y + filter.height <= first.y, `${width}`).toBe(true);
    await isSound(page, errors);
  }
});

test("the chosen filter is in sight on a low screen, and a long filter scrolls by itself", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.goto("/?level=advanced");
  await expect(choice(page, "Levels", "Advanced")).toBeInViewport({ ratio: 1 });
  await page.goto("/kit");
  const layout = page.locator("#filter-layout .light");
  const [topics, levels] = [layout.getByRole("navigation", { name: /^Topics beside/ }), layout.getByRole("navigation", { name: /^Levels beside/ })];
  await expect(topics.getByRole("link")).toHaveCount(40);
  const box = topics.locator("ul").locator("..");
  expect(await box.evaluate((element) => element.scrollHeight > element.clientHeight * 3)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 700 });
  await layout.evaluate((element) => element.scrollIntoView({ block: "start", behavior: "instant" }));
  await expect(topics.locator("[aria-current]")).toBeInViewport();
  await expect(levels.getByRole("link").last()).toBeInViewport({ ratio: 1 });
});

test("a wide screen is used from edge to edge", async ({ page }) => {
  await page.setViewportSize({ width: 2048, height: 1000 });
  await page.goto("/");
  const box = async (css: string, at = 0) => (await page.locator(css).nth(at).boundingBox())!;
  const [first, fourth, fifth] = [await box("article"), await box("article", 3), await box("article", 4)];
  expect([fourth.y, fifth.x]).toEqual([first.y, first.x]);
  expect(2048 - fourth.x - fourth.width).toBeLessThan(32);
  expect((await box("header a")).x).toBeLessThan(32);
  expect((await box("footer")).height).toBeLessThan(48);
});

test("the lessons stand beside the course, and below it on a phone", async ({ page }) => {
  await page.goto(`/courses/${courseId("A very long title that keeps going to see what a card, a page header and a breadcrumb do with it, including a word like Pneumonoultramicroscopicsilicovolcanoconiosisantidisestablishmentarianism")}`);
  const start = page.getByRole("link", { name: "Start course" });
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
