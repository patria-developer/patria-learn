/** A member bookmarks lessons and finds their notes again. It signs people in and changes courses, so it runs in a throwaway stack only. */
import { expect, test, type Page } from "@playwright/test";
import { courseId, inTestStack, isSound, run, showIn, signInAsNew, watchErrors } from "./helpers";

// MAY_CHANGE is for another copy of the site that may be thrown away, with sample-data.sql in it.
test.skip(!inTestStack && !process.env.MAY_CHANGE, "signs people in and changes a course");
const errors = watchErrors();
const someone = () => `Keeps ${Math.random().toString(36).slice(2, 8)}`;
const figma = "Figma auto layout";
const grid = "Responsive layouts with CSS Grid";
const rows = (page: Page) => page.getByRole("list", { name: "My notes" }).getByRole("listitem");
const titles = (page: Page) => rows(page).getByRole("heading");
const bookmark = (page: Page) => page.getByRole("button", { name: "Bookmark", exact: true });
const pick = async (page: Page, from: string, choice: RegExp) => {
  await page.locator("summary").filter({ hasText: `${from}: ` }).click();
  await page.getByRole("link", { name: choice }).click();
};

async function read(page: Page, course: string, lesson: string) {
  await page.goto(`/courses/${courseId(course)}`);
  await page.locator('[data-page="course"]').getByRole("link", { name: lesson }).click();
  await expect(page.getByRole("heading", { level: 1, name: lesson })).toBeVisible();
}
async function write(page: Page, words: string) {
  await page.getByRole("button", { name: "Write a note" }).click();
  const answer = page.waitForResponse((response) => response.url().endsWith("/note") && response.ok());
  await page.getByRole("textbox", { name: "My note" }).fill(words);
  await answer;
}
/** The first lesson of the course on CSS Grid. */
const firstOfGrid = () => run(`SELECT lessons.title FROM lessons JOIN chapters ON chapters.id = chapter_id JOIN courses ON courses.id = course_id WHERE courses.title = '${grid}' ORDER BY chapters.position, lessons.position LIMIT 1`).trim();

test("a visitor signs in first, and someone new is told how to begin", async ({ page }) => {
  await page.goto("/my-learning/notes");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fmy-learning%2Fnotes$/);
  await signInAsNew(page, someone());
  await page.goto("/my-learning");
  await page.getByRole("navigation", { name: "My learning pages" }).getByRole("link", { name: "Notes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "My notes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "You have no notes yet" })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "My learning" })).toHaveAttribute("aria-current", "page");
  await isSound(page, errors);
});

test("a member finds notes and bookmarks again, narrows them down, and takes a bookmark back", async ({ page }) => {
  test.slow();
  const lesson = firstOfGrid();
  await signInAsNew(page, someone());
  await read(page, figma, "Turn it on");
  await write(page, "Shift and A.\n  Then pick a direction.");
  await read(page, figma, "Padding and spacing");
  await bookmark(page).press("Enter");
  await expect(page.getByRole("button", { name: "Remove bookmark" })).toBeFocused();
  await expect(page.getByText("Bookmarked.")).toBeVisible();
  await read(page, grid, lesson);
  await write(page, "Columns first.");
  await bookmark(page).click();
  await page.getByRole("link", { name: "See My notes" }).click();

  await expect(titles(page)).toHaveText([lesson, "Padding and spacing", "Turn it on"]);
  await expect(rows(page).nth(1)).toContainText(/Figma auto layout · bookmarked/);
  // The note keeps its lines and its spaces.
  expect(await rows(page).nth(2).locator("p").last().innerText()).toBe("Shift and A.\n  Then pick a direction.");
  for (const [mode, width] of [["light", 1280], ["dark", 1280], ["light", 390], ["dark", 320]] as const) {
    await page.setViewportSize({ width, height: 844 });
    await showIn(page, mode);
    await isSound(page, errors);
  }
  await page.setViewportSize({ width: 1280, height: 800 });

  await pick(page, "Course", new RegExp(`^${figma}`));
  await expect(titles(page)).toHaveText(["Padding and spacing", "Turn it on"]);
  // The search keeps the course.
  const box = page.getByRole("main").getByRole("searchbox", { name: "Search my notes" });
  await box.fill("direction pick");
  await box.press("Enter");
  await expect(titles(page)).toHaveText(["Turn it on"]);
  await expect(page).toHaveURL(new RegExp(`course=${courseId(figma)}`));
  await box.fill("columns");
  await box.press("Enter");
  await expect(page.getByRole("heading", { name: "Nothing here matches “columns”" })).toBeVisible();
  await page.getByRole("link", { name: "Show all my notes" }).click();
  await expect(rows(page)).toHaveCount(3);
  await pick(page, "Show", /^Only bookmarks/);
  await expect(titles(page)).toHaveText([lesson, "Padding and spacing"]);

  await rows(page).nth(1).getByRole("button", { name: "Remove bookmark" }).click();
  await expect(titles(page)).toHaveText([lesson]);
  await page.getByRole("button", { name: "Put it back" }).click();
  await expect(rows(page)).toHaveCount(2);
  await titles(page).getByRole("link", { name: "Padding and spacing" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Padding and spacing" })).toBeVisible();
  await page.getByRole("button", { name: "Remove bookmark" }).click();
  await expect(bookmark(page)).toBeFocused();
  await page.goto("/my-learning/notes");
  await expect(titles(page)).toHaveText([lesson, "Turn it on"]);
});

test("a course that is unpublished takes its notes off the list without a trace, and brings them back", async ({ page }) => {
  await signInAsNew(page, someone());
  await read(page, figma, "Turn it on");
  await write(page, "Stays.");
  const course = courseId(figma);
  try {
    run(`UPDATE courses SET status = 'unpublished' WHERE id = ${course}`);
    await page.goto(`/my-learning/notes?course=${course}`);
    await expect(page.getByRole("heading", { name: "You have no notes yet" })).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText(/Figma|Stays|Turn it on/);
  } finally {
    run(`UPDATE courses SET status = 'published' WHERE id = ${course}`);
  }
  // A link to a course they have nothing in shows all of it.
  await page.goto("/my-learning/notes?course=2147483647");
  await expect(rows(page)).toContainText(["Stays."]);
  await expect(page.locator("summary").filter({ hasText: "Course: " })).toHaveText("Course: All courses");
});
