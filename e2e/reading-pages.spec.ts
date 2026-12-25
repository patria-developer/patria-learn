/** How the course page and the lesson page use the screen, and what their script adds. */
import { expect, test } from "@playwright/test";
import { courseId, isSound, lessonId, watchErrors } from "./helpers";

test.describe.configure({ mode: "parallel" });
const errors = watchErrors();

const long = "A very long title that keeps going to see what a card, a page header and a breadcrumb do with it, including a word like Pneumonoultramicroscopicsilicovolcanoconiosisantidisestablishmentarianism";
const coursePage = (title: string) => `/courses/${courseId(title)}`;
const lessonPage = (course: string, lesson: string) => `/courses/${courseId(course)}/${lessonId(course, lesson)}`;

test("on a wide screen a lesson runs from side to side, and the text keeps its line", async ({ page }) => {
  await page.setViewportSize({ width: 2048, height: 1000 });
  await page.goto(lessonPage("Intro to Git", "Pull requests"));
  const list = (await page.getByRole("region", { name: "All lessons" }).boundingBox())!;
  const beside = (await page.getByRole("complementary", { name: "On this page, and the next lesson" }).boundingBox())!;
  const text = (await page.locator('[data-page="lesson"] p').filter({ hasText: "asks someone" }).boundingBox())!;
  expect(list.x).toBeLessThan(64);
  expect(2048 - beside.x - beside.width).toBeLessThan(64);
  expect(text.width).toBeLessThanOrEqual(553);
  expect(Math.abs(text.x + 276 - 1024)).toBeLessThan(100);
  await isSound(page, errors);

  // At a smaller screen the list stands beside the text, and on a phone it is behind the button under the title.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole("navigation", { name: "Lessons" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Lesson 5 of 5/ })).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("navigation", { name: "Lessons" })).toBeHidden();
  await page.getByRole("button", { name: /^Lesson 5 of 5/ }).click();
  await expect(page.getByRole("dialog", { name: "Lessons" }).locator('[aria-current="page"]')).toContainText("Pull requests");
  await isSound(page, errors);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("navigation", { name: "Lessons" })).toBeHidden();
});

test("the headings of a lesson stand beside it, and lead into its text", async ({ page }) => {
  await page.goto(lessonPage("Intro to Git", "Pull requests"));
  const links = page.getByRole("complementary").getByRole("listitem").getByRole("link");
  await expect(links).toHaveText(["Put your project on GitHub", "Ask for a review"]);
  await links.last().click();
  await expect(page.getByRole("heading", { level: 2, name: "Ask for a review" })).toBeInViewport();
  await expect(links.last()).toHaveAttribute("aria-current", "location");
});

test("code is copied with its button, and a browser that refuses gets it selected", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(lessonPage("Intro to Git", "Your first commit"));
  const code = page.getByRole("group", { name: "Code" }).first();
  // The button of the first block, whatever it says at the time.
  const button = code.locator("xpath=..").getByRole("button");
  await button.click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect((await page.evaluate(() => navigator.clipboard.readText())).replaceAll("\r\n", "\n")).toBe(await code.textContent());
  await expect(button).toBeVisible();

  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("no"));
    document.execCommand = () => false;
  });
  await button.click();
  await expect(page.getByRole("button", { name: "Press Ctrl+C" })).toBeVisible();
  expect(await page.evaluate(() => getSelection()!.toString())).toContain((await code.textContent())!.split("\n")[0]!);
  await isSound(page, errors);
});

test("one lesson among many is found by a word or its number, on the course page and beside a lesson", async ({ page }) => {
  for (const address of [coursePage(long), lessonPage(long, "Step 2 of many")]) {
    await page.goto(address);
    const list = page.getByRole("navigation", { name: "Lessons" });
    const find = list.getByRole("searchbox", { name: "Find a lesson by its title or number" });
    await find.fill("step 90");
    await expect(list.getByRole("listitem").getByRole("link")).toHaveText([/^90Step 90 of many/]);
    await find.fill("xyzzy");
    await expect(list.getByText("No lesson has “xyzzy” in its title.")).toBeVisible();
    await list.getByRole("button", { name: "Show all lessons" }).click();
    await expect(list.getByRole("listitem").getByRole("link")).toHaveCount(100);
    await find.fill("90");
    await find.press("Escape");
    await expect(find).toHaveValue("");
    await isSound(page, errors);
  }
  // A short course has no box.
  await page.goto(coursePage("Intro to Git"));
  await expect(page.getByRole("navigation", { name: "Lessons" }).getByRole("searchbox")).toHaveCount(0);
});

test("the browser keeps the last lesson read, and nothing moves when the course page says so", async ({ page }) => {
  await page.goto(lessonPage("Intro to Git", "Undo a mistake"));
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("last-lesson") ?? "null"))).toEqual({
    course: courseId("Intro to Git"),
    lesson: lessonId("Intro to Git", "Undo a mistake"),
    at: 2,
    of: 5,
    title: "Undo a mistake",
    courseTitle: "Intro to Git",
    href: new URL(page.url()).pathname,
  });
  const top = async () => (await page.getByRole("heading", { level: 2, name: "Lessons" }).boundingBox())!.y;
  // Without the page's script first, then with it.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(/\.js(\?|$)/, (route) => route.abort());
  await page.goto(coursePage("Intro to Git"));
  await expect(page.getByRole("link", { name: "Start reading" })).toBeVisible();
  const before = await top();
  await page.unroute(/\.js(\?|$)/);
  await page.reload();
  await expect(page.getByRole("link", { name: "Go on with lesson 3" })).toBeVisible();
  await expect(page.getByText("You stopped at Undo a mistake")).toBeVisible();
  expect(await top()).toBe(before);
});

test("more courses of the topic stand under a course and after its last lesson", async ({ page }) => {
  for (const address of [coursePage("Intro to Git"), lessonPage("Intro to Git", "Pull requests")]) {
    await page.goto(address);
    const more = page.getByRole("region", { name: "More Backend courses" });
    await expect(more.getByRole("article").first()).toBeVisible();
    await expect(more.getByRole("link", { name: /^All \d+ in Backend$/ })).toBeVisible();
    await expect(more).not.toContainText(/Draft about Git|Taken down course/);
    await isSound(page, errors);
  }
  await page.goto(lessonPage("Intro to Git", "Branches"));
  await expect(page.getByRole("region", { name: "More Backend courses" })).toHaveCount(0);
  // Its topic is hidden from the catalog, so it isn't named or linked.
  await page.goto(coursePage("Reading a spreadsheet"));
  await expect(page.getByRole("region", { name: "Newest courses" })).toBeVisible();
});

test("without JavaScript a long course has no box that does nothing", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  await page.goto(coursePage(long));
  await expect(page.getByRole("searchbox", { name: "Find a lesson by its title or number" })).toBeHidden();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(lessonPage("Intro to Git", "Your first commit"));
  // The sheet with the lessons opens without a script.
  await page.getByRole("button", { name: /^Lesson 2 of 5/ }).click();
  await page.getByRole("dialog", { name: "Lessons" }).getByRole("link", { name: "Branches" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Branches" })).toBeVisible();
  await page.close();
});
