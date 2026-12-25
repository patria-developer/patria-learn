/** The catalog's front table, a member's courses and the matched lesson, on sample-data.sql and Intro to Git. */
import { expect, test, type Page } from "@playwright/test";
import { courseId, isSound, lessonId, watchErrors } from "./helpers";

test.describe.configure({ mode: "parallel" });
const errors = watchErrors();

const front = (page: Page) => page.getByRole("region", { name: "Newest course" });
/** What the lesson page keeps in the reader's browser. */
const remember = (page: Page, course: string, lesson: string, at: number, of: number) => {
  const kept = { course: courseId(course), lesson: lessonId(course, lesson), at, of, title: lesson, courseTitle: course, href: `/courses/${courseId(course)}/${lessonId(course, lesson)}` };
  return page.addInitScript((kept) => localStorage.setItem("last-lesson", JSON.stringify(kept)), kept);
};

test("a reader who was in the newest course goes on from there", async ({ page }) => {
  await remember(page, "Intro to Git", "Undo a mistake", 2, 5);
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  await page.goto("/", { waitUntil: "networkidle" });
  const button = front(page).getByRole("link", { name: "Go on with lesson 3 of 5" });
  await expect(button).toBeVisible();
  await expect(front(page).getByText("You were reading")).toBeHidden();
  await isSound(page, errors);
  // What was read last stays in the browser: its page isn't fetched ahead.
  const there = `/courses/${courseId("Intro to Git")}/${lessonId("Intro to Git", "Undo a mistake")}`;
  expect(asked.filter((path) => path.startsWith(there))).toEqual([]);
  await button.click();
  await expect(page.getByRole("heading", { level: 1, name: "Undo a mistake" })).toBeVisible();
});

test("a reader who was in another course is told which, in room that was there from the start", async ({ page }) => {
  await remember(page, "Figma auto layout", "A button", 3, 5);
  const there = `/courses/${courseId("Figma auto layout")}/${lessonId("Figma auto layout", "A button")}`;
  const asked: string[] = [];
  page.on("request", (request) => asked.push(new URL(request.url()).pathname));
  for (const [width, height] of [[1280, 800], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    // Without the page's scripts only the one written into the page runs: it keeps the room.
    await page.route("**/_next/static/**/*.js", (route) => route.abort());
    await page.goto("/");
    const before = (await front(page).boundingBox())!.height;
    await page.unroute("**/_next/static/**/*.js");
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(front(page)).toContainText(/You were reading Figma auto layout[\s\S]*Go on with lesson 4 of 5: A button/);
    await expect(front(page).getByRole("link", { name: "Start reading" })).toBeVisible();
    expect((await front(page).boundingBox())!.height, `${width}`).toBe(before);
    errors.length = 0;
    await isSound(page, errors);
  }
  expect(asked.filter((path) => path.startsWith(there))).toEqual([]);
});

test("broken or foreign memory changes nothing", async ({ page }) => {
  for (const kept of ["{", JSON.stringify({ course: 1, lesson: 2, at: 0, of: 1, href: "//example.com/x" })]) {
    await page.goto("/");
    await page.evaluate((kept) => localStorage.setItem("last-lesson", kept), kept);
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(front(page).getByRole("link", { name: "Start reading" }), kept).toBeVisible();
    await expect(front(page).locator('a[href^="//"]'), kept).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test("an author's name leads to their courses, and back", async ({ page }) => {
  await page.goto("/");
  await page.locator("article:visible").getByRole("link", { name: "Rina" }).first().click();
  await expect(page).toHaveURL(/\?author=[\w-]+$/);
  await expect(page).toHaveTitle("Courses by Rina · Patria Learn");
  await expect(page.getByRole("heading", { level: 2, name: "Rina" })).toBeVisible();
  await expect(page.getByText("3 courses in Frontend", { exact: true })).toBeVisible();
  await expect(page.locator("article h3")).toHaveText(["Responsive layouts with CSS Grid", "Keyboard friendly pages", "Semantic HTML"]);
  await isSound(page, errors);
  // A search among them stays with them, and can look everywhere.
  await page.getByRole("searchbox").fill("git");
  await page.getByRole("searchbox").press("Enter");
  await expect(page.getByRole("heading", { name: "No course or lesson matches “git” here." })).toBeVisible();
  await page.getByRole("link", { name: /^Search all topics: \d+ courses?$/ }).click();
  await expect(page).toHaveURL(/\/\?q=git$/);
  await page.goBack();
  await page.getByRole("link", { name: "Clear search" }).click();
  await page.getByRole("link", { name: "Show all courses" }).click();
  await expect(front(page)).toBeVisible();
});

test("an address that names no member with a course is not found", async ({ request }) => {
  for (const author of ["nobody", "sample-sari", "a%20b", ""]) expect((await request.get(`/?author=${author}`)).status(), author).toBe(404);
});

test("a search says which lesson matched, and leads to it", async ({ page }) => {
  await page.goto("/?q=commit");
  const lesson = page.getByRole("link", { name: "Lesson 2: Your first commit" });
  await expect(lesson.locator("mark")).toHaveText("commit");
  await isSound(page, errors);
  await lesson.click();
  await expect(page.getByRole("heading", { level: 1, name: "Your first commit" })).toBeVisible();
});

test("two covers never move under one name", async ({ page }) => {
  await page.setViewportSize({ width: 2048, height: 900 });
  for (const path of ["/", "/?sort=title"]) {
    await page.goto(path);
    const names = await page.locator("body *").evaluateAll((all) => all.map((element) => getComputedStyle(element).viewTransitionName).filter((name) => name.startsWith("course-")));
    expect(names.length, path).toBeGreaterThan(8);
    expect(new Set(names).size, path).toBe(names.length);
  }
});

test("without JavaScript the catalog has covers, the front table and the links of names", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL, viewport: { width: 390, height: 844 } });
  await page.goto("/");
  await expect(front(page).getByRole("link", { name: "Start reading" })).toBeVisible();
  // Covers, also on a phone: rows are the script's doing.
  expect((await page.locator("article:visible").first().boundingBox())!.height).toBeGreaterThan(200);
  await page.locator("article:visible").getByRole("link", { name: "Rina" }).first().click();
  await expect(page.getByRole("heading", { level: 2, name: "Rina" })).toBeVisible();
  await page.close();
});
