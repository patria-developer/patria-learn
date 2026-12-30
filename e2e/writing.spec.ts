/**
 * Writing and publishing a course: the whole way, and the ways it can go wrong. It only makes courses of practice members,
 * with a mark in their titles, and deletes them afterwards. Needs the database, so it runs on a copy with the practice
 * sign-in: the test stack, or `bun run dev`.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { devStack, sql, testStack } from "../scripts/lib/stack";
import { cutLetters, inTestStack, openAccountMenu, showIn, signIn, version, watchErrors } from "./helpers";

const stack = inTestStack ? testStack : devStack;
const run = (text: string) => sql(stack, version, text);
const quoted = (text: string) => `'${text.replaceAll("'", "''")}'`;

/** In every title made here. */
const mark = `e2e-${Math.random().toString(36).slice(2, 8)}`;
const named = (title: string) => `${title} ${mark}`;
test.afterAll(() => {
  run(`DELETE FROM courses WHERE title LIKE ${quoted(`%${mark}%`)}`);
});

// Each test walks several pages, and asks the database through Docker.
test.describe.configure({ timeout: 90_000 });

const errors = watchErrors();
/** A refused save is an answer the page asked for, and the browser still writes it down as an error. */
const real = () => errors.filter((error) => !/Failed to load resource/.test(error));

const bar = (page: Page) => page.locator("[data-form-bar]");
const editor = (page: Page) => page.getByRole("textbox", { name: "Text of the lesson" });
const lessonTitle = (page: Page) => page.getByRole("textbox", { name: "Lesson title" });
const saved = (page: Page) => expect(bar(page)).toContainText("Saved", { timeout: 20_000 });
const courseTitle = (page: Page) => page.getByRole("textbox", { name: "What is your course called?" });
const start = (page: Page) => page.getByRole("button", { name: "Start the course" });
const newChapter = (page: Page) => page.getByRole("textbox", { name: "New chapter" });
const newLesson = (page: Page) => page.getByRole("textbox", { name: /New lesson in chapter/ });
/** In the head of the course, and again beside the button that published it. */
const seeReaders = (page: Page) => page.getByRole("link", { name: "See what readers see" }).first();

const courseRow = (id: number) => JSON.parse(run(`SELECT row_to_json(c) FROM courses c WHERE id = ${id}`) || "null") as { title: string; status: string; description: string; outcomes: string[]; prerequisites: string } | null;
const lessonRow = (id: number) =>
  JSON.parse(run(`SELECT json_build_object('title', title, 'body', body::text) FROM lessons WHERE id = ${id}`) || "null") as { title: string; body: string } | null;
const inDatabase = (lesson: number, words: string) => expect.poll(() => lessonRow(lesson)?.body ?? "", { timeout: 20_000 }).toContain(words);

/** Light and dark, without an error, nothing wider than the screen. */
async function sound(page: Page) {
  for (const mode of ["light", "dark"] as const) {
    await showIn(page, mode);
    // Colors change over a moment, and axe would measure them half way.
    await page.waitForTimeout(400);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => `${mode} ${id}: ${nodes.map((node) => node.target).join(", ")}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    expect(await cutLetters(page)).toEqual([]);
  }
  await showIn(page, "light");
  expect(real()).toEqual([]);
}

async function pickTopic(page: Page) {
  await page.getByRole("combobox", { name: "Topic" }).click();
  await page.getByRole("option").first().click();
}

/** Makes a draft with one chapter and its lessons, through the pages. */
async function draft(page: Page, title: string, lessons = ["First steps"]) {
  await page.goto("/my-courses/new");
  await courseTitle(page).fill(title);
  await start(page).click();
  await expect(page).toHaveURL(/\/my-courses\/\d+$/);
  const id = Number(page.url().split("/").at(-1));
  await page.getByRole("textbox", { name: "Short description" }).fill("What you will be able to do.");
  await pickTopic(page);
  await page.getByRole("textbox", { name: "New chapter" }).fill("Getting started");
  await page.getByRole("button", { name: "Add chapter" }).click();
  for (const lesson of lessons) {
    await page.getByRole("textbox", { name: /New lesson in chapter/ }).fill(lesson);
    await page.getByRole("button", { name: "Add lesson" }).click();
  }
  const ids: number[] = [];
  for (const lesson of lessons) {
    const link = page.getByRole("link", { name: lesson, exact: true });
    await expect(link).toHaveAttribute("href", new RegExp(`/my-courses/${id}/\\d+$`), { timeout: 20_000 });
    ids.push(Number((await link.getAttribute("href"))!.split("/").at(-1)));
  }
  await saved(page);
  return { id, lessons: ids, path: `/my-courses/${id}` };
}

async function write(page: Page, lessonPath: string, words: string) {
  await page.goto(lessonPath);
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText(words);
}

/** A draft with a written lesson, published. */
async function published(page: Page, title: string, words = "The first words.") {
  const course = await draft(page, title);
  const path = `${course.path}/${course.lessons[0]}`;
  await write(page, path, words);
  await saved(page);
  await page.goto(course.path);
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(seeReaders(page)).toBeVisible();
  return { ...course, lessonPath: path, lesson: course.lessons[0]! };
}

/** As when someone switches to another tab and back. */
async function comeBack(page: Page) {
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  // Time for an answer that would replace the page.
  await page.waitForTimeout(1_500);
}

/** Someone who never signed in. */
async function visitor(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ baseURL });
  return { context, page: await context.newPage() };
}
async function otherTab(context: BrowserContext, path: string) {
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

test("main path: from nothing to a course that a visitor reads", async ({ page, browser, baseURL }) => {
  test.setTimeout(180_000);
  const title = named("Growing tomatoes");
  await signIn(page, "Rina");
  // On a phone the header has no room for the button, so it is in the account menu.
  if (page.viewportSize()!.width < 640) {
    await openAccountMenu(page);
    await page.getByRole("menuitem", { name: "Write a course" }).click();
  } else await page.getByRole("link", { name: "Write a course" }).click();
  await expect(page).toHaveTitle("New course · Patria Learn");
  // For a moment the page before may have left its tag behind.
  await expect(page.locator('meta[name="robots"]')).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");

  await expect(courseTitle(page)).toBeFocused();
  await start(page).click();
  await expect(page.getByRole("main")).toContainText("Give the course a title.");
  await sound(page);

  await courseTitle(page).fill(title);
  // Pressed twice: one course.
  await start(page).dblclick();
  await expect(page).toHaveURL(/\/my-courses\/\d+$/);
  await expect(page).toHaveTitle(`${title} · Patria Learn`);
  expect(run(`SELECT count(*) FROM courses WHERE title = ${quoted(title)}`)).toBe("1");
  const id = Number(page.url().split("/").at(-1));
  // Nothing was made for the author.
  expect(run(`SELECT count(*) FROM chapters WHERE course_id = ${id}`)).toBe("0");

  const main = page.getByRole("main");
  await expect(main).toContainText("Only you can see it.");
  await expect(page.getByRole("link", { name: "See what readers see" })).toHaveCount(0);

  await expect(newChapter(page)).toBeFocused();
  await page.keyboard.type("Seeds");
  await page.keyboard.press("Enter");
  await expect(newLesson(page)).toBeFocused();
  await page.keyboard.type("Sowing");
  await page.keyboard.press("Enter");
  await expect(newLesson(page)).toBeFocused();
  await expect(main).toContainText("Empty, readers don't see it");
  await saved(page);

  // Publishing lists what is missing, and each line leads to its field.
  const publish = page.getByRole("button", { name: "Publish", exact: true });
  const missing = page.locator("[data-problems]").getByRole("button");
  await publish.click();
  await expect(missing).toHaveText(["Add a short description. Readers see it in the catalog.", "Choose a topic.", "Write at least one lesson. Empty lessons are not shown to readers."]);
  await sound(page);
  await missing.filter({ hasText: "Write at least one" }).click();
  await expect(page.getByRole("link", { name: "Write “Sowing”" })).toBeFocused();
  await missing.filter({ hasText: "Choose a topic." }).click();
  await expect(page.getByRole("combobox", { name: "Topic" })).toBeFocused();
  await pickTopic(page);
  await missing.filter({ hasText: "Add a short description." }).click();
  await expect(page.getByRole("textbox", { name: "Short description" })).toBeFocused();
  await page.keyboard.type("Grow your first tomato plant.");
  await page.getByRole("radio", { name: "Intermediate" }).check();
  await saved(page);
  // Only what is still missing is named.
  await expect(missing).toHaveText(["Write at least one lesson. Empty lessons are not shown to readers."]);
  expect(courseRow(id)!.status).toBe("draft");
  await expect(page.getByRole("link", { name: "Sowing", exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Sowing", exact: true }).click();
  await expect(page).toHaveTitle(`Sowing · ${title} · Patria Learn`);
  const lesson = Number(page.url().split("/").at(-1));
  // An empty lesson opens with the cursor in its text.
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type("Put the seeds in warm soil.");
  await inDatabase(lesson, "warm soil");
  await saved(page);
  await sound(page);

  await page.getByRole("link", { name: "Back to the course" }).click();
  await expect(page).toHaveURL(new RegExp(`/my-courses/${id}$`));
  await expect(main).not.toContainText("Empty, readers don't see it");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(main).toContainText("Anyone can read it.");
  await sound(page);
  const readerPath = (await seeReaders(page).getAttribute("href"))!;

  const reader = await visitor(browser, baseURL);
  await reader.page.goto(readerPath);
  await expect(reader.page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await reader.page.getByRole("link", { name: /Sowing/ }).first().click();
  await expect(reader.page.getByRole("main")).toContainText("Put the seeds in warm soil.");

  // A change to a published course waits for the button.
  await page.getByRole("link", { name: "Sowing", exact: true }).click();
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" Water them daily.");
  await expect(bar(page)).toContainText("Press Save changes to show them to readers.");
  await page.waitForTimeout(6_000);
  expect(lessonRow(lesson)!.body).not.toContain("Water them daily");
  await sound(page);
  await page.getByRole("button", { name: "Save changes" }).click();
  await saved(page);
  await reader.page.reload();
  await expect(reader.page.getByRole("main")).toContainText("Water them daily.");

  await page.getByRole("link", { name: "Back to the course" }).click();
  await page.getByRole("button", { name: "Unpublish" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Unpublish" }).click();
  await expect(main).toContainText("Unpublished");
  expect((await reader.page.goto(readerPath))!.status()).toBe(404);
  await reader.context.close();

  await page.getByRole("button", { name: "Delete course" }).click();
  await expect(page.getByRole("alertdialog")).toContainText(title);
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete course" }).click();
  await expect(page).toHaveURL(/\/my-courses$/);
  await expect(page.getByRole("main")).toContainText(`Deleted “${title}”.`);
  await expect(page.getByRole("main").getByRole("heading", { name: title })).toHaveCount(0);
  expect(courseRow(id)).toBeNull();
  expect(real()).toEqual([]);
});

/** Takes hold of a handle and lets go at the lower edge of something else, with a finger where the screen has touch. */
async function drag(page: Page, handle: Locator, onto: Locator, touch: boolean) {
  await handle.scrollIntoViewIfNeeded();
  const from = (await handle.boundingBox())!;
  const to = (await onto.boundingBox())!;
  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const end = { x: start.x + 10, y: to.y + to.height - 3 };
  const steps = Array.from({ length: 12 }, (_, step) => ({ x: start.x + ((end.x - start.x) * (step + 1)) / 12, y: start.y + ((end.y - start.y) * (step + 1)) / 12 }));
  if (touch) {
    // Real touches: the browser would scroll the page with them if the handle didn't hold them.
    const client = await page.context().newCDPSession(page);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number }[]) => client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    await send("touchStart", [start]);
    for (const step of steps) await send("touchMove", [step]);
    await send("touchEnd", []);
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (const step of steps) await page.mouse.move(step.x, step.y);
    await page.mouse.up();
  }
}

test("what readers will learn and need first: from a pasted list to the course page, and gone again", async ({ page, browser, baseURL }) => {
  await signIn(page, "Rina");
  const course = await published(page, named("With a brief"));
  const learn = page.getByRole("textbox", { name: "What readers will learn" });
  const need = page.getByRole("textbox", { name: "What readers need first" });
  const save = page.getByRole("button", { name: "Save changes" });
  const reader = await visitor(browser, baseURL);
  const readers = (await seeReaders(page).getAttribute("href"))!;
  const main = reader.page.getByRole("main");

  // Without them the page starts with the lessons.
  await reader.page.goto(readers);
  await expect(main.getByRole("heading", { level: 2 }).first()).toHaveText("Lessons");

  // Enter makes the next line, and a pasted list brings its signs along.
  await learn.click();
  await page.keyboard.type("Sow a seed");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("- Water a plant\n- ازرع نبتة\n");
  await expect(learn).toHaveValue("Sow a seed\n- Water a plant\n- ازرع نبتة\n");
  await need.fill("A pot, and soil.");
  await save.click();
  await saved(page);
  expect(courseRow(course.id)).toMatchObject({ outcomes: ["Sow a seed", "Water a plant", "ازرع نبتة"], prerequisites: "A pot, and soil." });
  await sound(page);

  await reader.page.reload();
  await expect(main.getByRole("heading", { level: 2 })).toContainText(["What you'll learn", "What you need first", "Lessons"]);
  await expect(main.getByRole("list", { name: "What you'll learn" }).getByRole("listitem")).toHaveText(["Sow a seed", "Water a plant", "ازرع نبتة"]);
  await expect(main).toContainText("A pot, and soil.");
  await sound(reader.page);
  for (const width of [390, 320]) {
    await reader.page.setViewportSize({ width, height: 844 });
    await sound(reader.page);
  }

  // Too much: the field says so, nothing is saved, and the words stay.
  const many = Array.from({ length: 12 }, (_, index) => `Line ${index + 1}`).join("\n");
  await learn.fill(many);
  await expect(page.getByText("These are 12 lines, and 10 fit. Take out 2.")).toBeVisible();
  await expect(learn).toHaveAttribute("aria-invalid", "true");
  await save.click();
  await expect(bar(page)).toContainText("shorten what is marked in red");
  await expect(learn).toHaveValue(many);
  expect(courseRow(course.id)!.outcomes).toHaveLength(3);

  await learn.fill("");
  await need.fill("");
  await save.click();
  await saved(page);
  await reader.page.reload();
  await expect(main.getByRole("heading", { level: 2 }).first()).toHaveText("Lessons");
  await expect(main.getByRole("heading", { name: /^What you/ })).toHaveCount(0);
  await reader.context.close();
  expect(real()).toEqual([]);
});

test("chapters and lessons are dragged to another place, and keep their addresses", async ({ page, hasTouch }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Dragging"), ["Alpha", "Beta", "Gamma"]);
  await page.getByRole("textbox", { name: "New chapter" }).fill("Second");
  await page.getByRole("button", { name: "Add chapter" }).click();
  const order = () =>
    run(`SELECT string_agg(h.title || ': ' || coalesce((SELECT string_agg(l.title || ' ' || l.id, ', ' ORDER BY l.position) FROM lessons l WHERE l.chapter_id = h.id), '-'), ' | ' ORDER BY h.position) FROM chapters h WHERE h.course_id = ${course.id}`);
  const [alpha, beta, gamma] = course.lessons.map((id, index) => `${["Alpha", "Beta", "Gamma"][index]} ${id}`);
  await expect.poll(order, { timeout: 20_000 }).toBe(`Getting started: ${alpha}, ${beta}, ${gamma} | Second: -`);
  const handle = (kind: string, title: string) => page.getByRole("button", { name: new RegExp(`^Drag ${kind} .*${title}`) });
  const lessonRow = (title: string) => page.getByRole("listitem").filter({ has: page.getByRole("link", { name: title, exact: true }) }).last();

  await drag(page, handle("lesson", "Alpha"), lessonRow("Gamma"), hasTouch);
  await expect.poll(order, { timeout: 20_000 }).toBe(`Getting started: ${beta}, ${gamma}, ${alpha} | Second: -`);
  await drag(page, handle("lesson", "Beta"), page.getByText("No lessons yet, so readers don't see this chapter"), hasTouch);
  await expect.poll(order, { timeout: 20_000 }).toBe(`Getting started: ${gamma}, ${alpha} | Second: ${beta}`);
  await drag(page, handle("chapter", "Getting started"), page.getByRole("list", { name: "Chapters" }).locator("> li").last(), hasTouch);
  await expect.poll(order, { timeout: 20_000 }).toBe(`Second: ${beta} | Getting started: ${gamma}, ${alpha}`);
  // The same without dragging.
  await handle("lesson", "Gamma").focus();
  for (const key of ["Space", "ArrowDown", "Space"]) await page.keyboard.press(key);
  await expect.poll(order, { timeout: 20_000 }).toBe(`Second: ${beta} | Getting started: ${alpha}, ${gamma}`);
  await saved(page);
  expect(real()).toEqual([]);
});

/** Presses Tab until this has the focus. */
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let presses = 0; presses < 120; presses++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reaches ${target}`);
}
async function press(page: Page, target: Locator, key = "Enter") {
  await tabTo(page, target);
  await page.keyboard.press(key);
}

test("the whole way by keyboard", async ({ page }) => {
  test.setTimeout(150_000);
  const title = named("Keyboard only");
  await signIn(page, "Rina");
  await press(page, page.getByRole("link", { name: "Write a course" }));
  await expect(courseTitle(page)).toBeFocused();
  await page.keyboard.type(title);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/my-courses\/\d+$/);

  await expect(newChapter(page)).toBeFocused();
  await page.keyboard.type("One");
  await page.keyboard.press("Enter");
  await expect(newLesson(page)).toBeFocused();
  await page.keyboard.type("Only lesson");
  await page.keyboard.press("Enter");
  await expect(newLesson(page)).toBeFocused();
  await tabTo(page, page.getByRole("textbox", { name: "Short description" }));
  await page.keyboard.type("Without a mouse.");
  await press(page, page.getByRole("combobox", { name: "Topic" }));
  await expect(page.getByRole("option").first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await saved(page);
  await press(page, page.getByRole("link", { name: "Only lesson", exact: true }));
  // The cursor is in the text of an empty lesson already.
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type("Typed with the keyboard.");
  await saved(page);
  await press(page, page.getByRole("link", { name: "Back to the course" }));
  await press(page, page.getByRole("button", { name: "Publish", exact: true }));
  await expect(page.getByRole("main")).toContainText("Anyone can read it.");
  await press(page, page.getByRole("button", { name: "Delete course" }));
  await press(page, page.getByRole("alertdialog").getByRole("button", { name: "Delete course" }));
  await expect(page).toHaveURL(/\/my-courses$/);
});

test("the answer to a save gets lost, and more is typed: the new words arrive", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Lost answer"));
  const lesson = course.lessons[0]!;
  await page.goto(`${course.path}/${lesson}`);
  let lost = false;
  await page.route(`**/api/my-courses/${course.id}/${lesson}`, async (route) => {
    if (lost) return route.continue();
    lost = true;
    await route.fetch();
    await route.abort("connectionreset");
  });
  await editor(page).click();
  await page.keyboard.type("Before. ");
  await expect(bar(page)).toContainText("Not saved yet. Trying again…");
  await page.keyboard.type("After.");
  await inDatabase(lesson, "Before. After.");
  await saved(page);
});

test("typing for 20 seconds while every answer takes 6: no quarrel with itself", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, "Rina");
  const course = await draft(page, named("Slow answers"));
  const lesson = course.lessons[0]!;
  await page.goto(`${course.path}/${lesson}`);
  await page.route(`**/api/my-courses/${course.id}/${lesson}`, async (route) => {
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 6_000));
    await route.fulfill({ response });
  });
  await editor(page).click();
  for (let second = 1; second <= 20; second++) {
    await page.keyboard.type(`${second} `);
    await expect(bar(page)).not.toContainText("changed somewhere else", { timeout: 100 });
    await page.waitForTimeout(1_000);
  }
  await inDatabase(lesson, "19 20");
  await expect(bar(page)).not.toContainText("changed somewhere else");
  await saved(page);
});

test("outline changes while a save is on its way: nothing is made twice", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Numbers"));
  await page.route(`**/api/my-courses/${course.id}`, async (route) => {
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    await route.fulfill({ response });
  });
  const field = page.getByRole("textbox", { name: /New lesson in chapter/ });
  await field.fill("Second");
  await page.getByRole("button", { name: "Add lesson" }).click();
  await page.waitForTimeout(1_500);
  // The save with "Second" is out. The field keeps the focus, and what follows goes with the next one.
  await field.fill("Third");
  await field.press("Enter");
  await expect(field).toBeFocused();
  await saved(page);
  await expect
    .poll(() => run(`SELECT string_agg(l.title, ',' ORDER BY l.id) FROM lessons l JOIN chapters h ON h.id = l.chapter_id WHERE h.course_id = ${course.id}`), { timeout: 20_000 })
    .toBe("First steps,Second,Third");
  const second = run(`SELECT l.id FROM lessons l JOIN chapters h ON h.id = l.chapter_id WHERE h.course_id = ${course.id} AND l.title = 'Second'`);
  await expect(page.getByRole("link", { name: "Second", exact: true })).toHaveAttribute("href", `${course.path}/${second}`);
});

test("two tabs on one lesson: the second is told, and keeps its text also after a reload", async ({ page, context }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Two tabs"));
  const path = `${course.path}/${course.lessons[0]}`;
  await page.goto(path);
  const second = await otherTab(context, path);
  await editor(page).click();
  await page.keyboard.type("From the first tab.");
  await inDatabase(course.lessons[0]!, "From the first tab.");
  await editor(second).click();
  await second.keyboard.type("From the second tab.");
  await expect(bar(second)).toContainText("This was changed somewhere else", { timeout: 20_000 });
  await expect(editor(second)).toContainText("From the second tab.");
  expect(lessonRow(course.lessons[0]!)!.body).not.toContain("second tab");
  await sound(second);

  second.on("dialog", (dialog) => void dialog.accept());
  await second.getByRole("button", { name: "Reload" }).click();
  await expect(second.getByText("You have changes that weren't saved")).toBeVisible();
  await expect(second.getByRole("main")).toContainText("The server has something newer than these changes.");
  await sound(second);
  await second.getByRole("button", { name: "Use them" }).click();
  await expect(editor(second)).toContainText("From the second tab.");
  await inDatabase(course.lessons[0]!, "From the second tab.");
});

test("renamed in one tab, written in another: the new name stays, both ways round", async ({ page, context }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Renames"));
  const lesson = course.lessons[0]!;
  const path = `${course.path}/${lesson}`;

  // The lesson is open, and renamed in the outline.
  const open = await otherTab(context, path);
  await page.goto(course.path);
  await page.getByRole("button", { name: "Rename lesson “First steps”" }).click();
  await page.getByRole("textbox", { name: /New title for lesson/ }).fill("Renamed in the outline");
  await page.keyboard.press("Enter");
  await expect.poll(() => lessonRow(lesson)!.title, { timeout: 20_000 }).toBe("Renamed in the outline");
  await editor(open).click();
  await open.keyboard.type("Typed afterwards.");
  await expect(bar(open)).toContainText("This was changed somewhere else", { timeout: 20_000 });
  expect(lessonRow(lesson)!.title).toBe("Renamed in the outline");

  // The course page is open, and the lesson is renamed on its own page.
  await page.reload();
  await expect(page.getByRole("link", { name: "Renamed in the outline", exact: true })).toBeVisible();
  const again = await otherTab(context, path);
  await lessonTitle(again).fill("Renamed on its page");
  await expect.poll(() => lessonRow(lesson)!.title, { timeout: 20_000 }).toBe("Renamed on its page");
  await page.getByRole("textbox", { name: "Short description" }).fill("Changed on the old page.");
  await expect(bar(page)).toContainText("This was changed somewhere else", { timeout: 20_000 });
  expect(lessonRow(lesson)!.title).toBe("Renamed on its page");
});

test("a lesson deleted in another tab: the text stays", async ({ page, context }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Deleted"));
  await page.goto(`${course.path}/${course.lessons[0]}`);
  const outline = await otherTab(context, course.path);
  await outline.getByRole("button", { name: "Delete lesson “First steps”" }).click();
  await outline.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect.poll(() => lessonRow(course.lessons[0]!), { timeout: 20_000 }).toBeNull();
  await editor(page).click();
  await page.keyboard.type("Still here.");
  await expect(bar(page)).toContainText("This lesson was deleted", { timeout: 20_000 });
  await expect(editor(page)).toContainText("Still here.");
  // Its page doesn't exist any more, so there is nothing to reload: the way out leads elsewhere.
  await expect(page.getByRole("button", { name: "Reload" })).toHaveCount(0);
  await expect(bar(page).getByRole("link", { name: "Go to My courses" })).toHaveAttribute("href", "/my-courses");
});

test("a draft published in another tab: readers get nothing until Save changes", async ({ page, context }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Published meanwhile"));
  const lesson = course.lessons[0]!;
  const path = `${course.path}/${lesson}`;
  await write(page, path, "Ready.");
  await saved(page);
  const outline = await otherTab(context, course.path);
  await outline.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(outline.getByRole("main")).toContainText("Anyone can read it.");

  // This tab still thinks it is a draft.
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" Not for readers yet.");
  await expect(bar(page)).toContainText("This course is published now. Press Save changes to show this to readers.", { timeout: 20_000 });
  await page.waitForTimeout(3_000);
  expect(lessonRow(lesson)!.body).not.toContain("Not for readers yet");
  await page.getByRole("button", { name: "Save changes" }).click();
  await inDatabase(lesson, "Not for readers yet.");
});

test("Back within a second and Forward again: the text is there, and nothing quarrels", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Back"));
  const lesson = course.lessons[0]!;
  await page.goto(course.path);
  await page.getByRole("link", { name: "First steps", exact: true }).click();
  await editor(page).click();
  await page.keyboard.type("Quick.");
  await page.goBack();
  await expect(page.getByRole("textbox", { name: "New chapter" })).toBeVisible();
  await page.goForward();
  await expect(editor(page)).toContainText("Quick.");
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" And more.");
  await inDatabase(lesson, "Quick. And more.");
  await saved(page);
  await expect(page.getByText("You have changes that weren't saved")).toHaveCount(0);
});

test("Back on a published course: the changes are offered, never put back by themselves", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await published(page, named("Back published"));
  await page.getByRole("link", { name: "First steps", exact: true }).click();
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" Only mine.");
  await page.goBack();
  // The course page has to be there, or Forward comes before the lesson page was ever left.
  await expect(page.getByRole("textbox", { name: "New chapter" })).toBeVisible();
  await page.goForward();
  await expect(page.getByText("You have changes that weren't saved")).toBeVisible();
  await expect(editor(page)).not.toContainText("Only mine.");
  await sound(page);
  await page.getByRole("button", { name: "Use them" }).click();
  await expect(editor(page)).toContainText("Only mine.");
  await expect(bar(page)).toContainText("Press Save changes");
  expect(lessonRow(course.lesson)!.body).not.toContain("Only mine");
  await page.getByRole("button", { name: "Save changes" }).click();
  await inDatabase(course.lesson, "Only mine.");
});

test("leaving a published page with changes asks first, once, also from the header", async ({ page, context }) => {
  await signIn(page, "Rina");
  const course = await published(page, named("Leave"));
  await page.goto(course.lessonPath);
  let asked = 0;
  page.on("dialog", (dialog) => {
    asked++;
    void dialog.accept();
  });
  await editor(page).click();
  await page.keyboard.type("Unsaved.");
  const home = page.getByRole("banner").getByRole("link", { name: "Patria Learn" });

  // Ctrl+click opens another tab and leaves this one alone.
  const [tab] = await Promise.all([context.waitForEvent("page"), home.click({ modifiers: ["ControlOrMeta"] })]);
  await tab.close();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);

  await home.click();
  await expect(page.getByRole("alertdialog")).toContainText("Leave without saving?");
  await sound(page);
  await page.getByRole("button", { name: "Stay here" }).click();
  await expect(page).toHaveURL(new RegExp(`${course.lessonPath}$`));

  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "My courses" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Leave without saving?");
  await page.getByRole("alertdialog").getByRole("button", { name: "Leave" }).click();
  await expect(page).toHaveURL(/\/my-courses$/);
  expect(asked, "the browser doesn't ask a second time").toBe(0);
});

test("signed out while typing, someone else signs in: nothing changes and the text stays", async ({ page, context }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Session"));
  const lesson = course.lessons[0]!;
  await page.goto(`${course.path}/${lesson}`);
  // The page asks the server again as it opens. That answer has to be in before the session ends.
  await page.waitForLoadState("networkidle");
  await context.clearCookies();
  await editor(page).click();
  await page.keyboard.type("Typed signed out.");
  await expect(bar(page)).toContainText("You're signed out. Sign in again in a new tab, then come back here.", { timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Sign in in a new tab" })).toBeVisible();
  await sound(page);
  // Coming back to the tab doesn't throw the page away, though the member is still signed out.
  await comeBack(page);
  await expect(editor(page)).toContainText("Typed signed out.");
  await expect(page).toHaveURL(new RegExp(`${course.path}/${lesson}$`));

  const other = await context.newPage();
  await signIn(other, "Dimas");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(bar(page)).toContainText("or you're signed in as someone else", { timeout: 20_000 });
  await expect(editor(page)).toContainText("Typed signed out.");
  expect(lessonRow(lesson)!.body).not.toContain("Typed signed out");
  // And Dimas gets the same page as for a course that never existed.
  expect((await other.goto(course.path))!.status()).toBe(404);
  expect((await other.goto(`${course.path}/${lesson}`))!.status()).toBe(404);
  expect((await other.goto("/my-courses/999999999"))!.status()).toBe(404);
});

test("Save changes while signed out: the page and the text stay", async ({ page, context }) => {
  await signIn(page, "Rina");
  const course = await published(page, named("Signed out saving"));
  for (const [path, type, text] of [
    [course.lessonPath, () => editor(page).click(), "Lesson words."],
    [course.path, () => page.getByRole("textbox", { name: "Short description" }).click(), "Course words."],
  ] as const) {
    // Signing in from scratch each time: the sign-in page leads on to the page.
    await context.clearCookies();
    await signIn(page, "Rina", path);
    await page.waitForLoadState("networkidle");
    await type();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type(` ${text}`);
    await context.clearCookies();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(bar(page)).toContainText("You're signed out.");
    await comeBack(page);
    await expect(page.getByRole("main")).toContainText(text);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await page.evaluate(() => sessionStorage.clear());
    page.once("dialog", (dialog) => void dialog.accept());
  }
});

test("30,000 Japanese letters save by themselves, and when the page is hidden", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Long"));
  const lesson = course.lessons[0]!;
  await write(page, `${course.path}/${lesson}`, "あ".repeat(30_000));
  await inDatabase(lesson, "あ".repeat(1_000));
  await saved(page);
  await page.keyboard.type("ん");
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  // Sooner than the timer's second.
  await expect(bar(page)).toContainText(/Saving…|Saved/, { timeout: 800 });
  await inDatabase(lesson, "あん");
});

test("taken off by an admin, a hidden topic, and someone who has 50 courses", async ({ page }) => {
  const who = `Many ${mark}`;
  await page.goto("/sign-in?next=%2Fmy-courses%2Fnew");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.getByRole("textbox", { name: "Another name" }).fill(who);
  await page.getByRole("button", { name: "Sign in with this name" }).click();
  await expect(page.getByRole("button", { name: `Account menu for ${who}` })).toBeVisible();
  const course = await draft(page, named("Taken off"));

  const topic = named("Hidden");
  run(`INSERT INTO topics (name, position, hidden) VALUES (${quoted(topic)}, 999, true)`);
  try {
    run(`UPDATE courses SET taken_off_at = now(), status = 'unpublished', topic_id = (SELECT id FROM topics WHERE name = ${quoted(topic)}) WHERE id = ${course.id}`);
    await page.goto(course.path);
    const main = page.getByRole("main");
    await expect(main).toContainText("An admin took this course off. You can change it, and publish it again after an admin allows it.");
    await expect(page.getByRole("button", { name: "Publish", exact: true })).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "Topic" })).toContainText(topic);
    await page.getByRole("textbox", { name: "Short description" }).fill("Still mine to change.");
    await expect.poll(() => courseRow(course.id)!.description, { timeout: 20_000 }).toBe("Still mine to change.");
    await saved(page);
    await sound(page);
  } finally {
    run(`UPDATE courses SET topic_id = (SELECT min(id) FROM topics WHERE name <> ${quoted(topic)}) WHERE id = ${course.id}; DELETE FROM topics WHERE name = ${quoted(topic)}`);
  }

  run(`INSERT INTO courses (title, level, topic_id, author_name, author_id)
    SELECT c.title || ' ' || n, c.level, c.topic_id, c.author_name, c.author_id FROM courses c, generate_series(1, 49) n WHERE c.id = ${course.id}`);
  await page.goto("/my-courses/new");
  await expect(page.getByRole("main")).toContainText("You have 50 courses, which is the most one member can have. Delete one to make another.");
  await expect(start(page)).toHaveCount(0);
  await sound(page);
});

const account = (page: Page, name = "Rina") => page.getByRole("button", { name: `Account menu for ${name}` });
async function signOut(page: Page) {
  await openAccountMenu(page);
  await page.getByRole("menuitem", { name: "Sign out" }).click();
}
async function addChapter(page: Page, title: string) {
  await page.getByRole("textbox", { name: "New chapter" }).fill(title);
  await page.getByRole("button", { name: "Add chapter" }).click();
}
const chapters = (course: number) => Number(run(`SELECT count(*) FROM chapters WHERE course_id = ${course}`));
const offer = (page: Page) => page.getByText("You have changes that weren't saved");

/** The course page can be used: a change made there is saved, not told that it was changed somewhere else. */
async function stillSaves(page: Page, course: number) {
  await addChapter(page, "Another chapter");
  await expect.poll(() => chapters(course), { timeout: 20_000 }).toBe(2);
  await saved(page);
  await expect(bar(page)).not.toContainText("changed somewhere else");
}

test("back to the course at once: it gets the name and the text the lesson saved on the way out", async ({ page }) => {
  await signIn(page, "Rina");
  for (const change of ["name", "text"] as const) {
    const course = await draft(page, named(`Left at once, ${change}`));
    const lesson = course.lessons[0]!;
    // Slow, so the course page asks for itself before the save has arrived.
    await page.route(`**/api/my-courses/${course.id}/${lesson}`, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      await route.continue();
    });
    await page.getByRole("link", { name: "First steps", exact: true }).click();
    if (change === "name") await lessonTitle(page).fill("Renamed on the way out");
    else {
      await editor(page).click();
      await page.keyboard.type("Written on the way out.");
    }
    await page.getByRole("link", { name: "Back to the course" }).click();
    if (change === "name") await expect(page.getByRole("link", { name: "Renamed on the way out", exact: true })).toBeVisible({ timeout: 10_000 });
    else {
      await expect(page.getByRole("textbox", { name: "New chapter" })).toBeVisible();
      await inDatabase(lesson, "Written on the way out.");
      await expect(page.getByRole("main")).not.toContainText("Empty, so readers don't see it", { timeout: 10_000 });
    }
    await stillSaves(page, course.id);
    if (change === "name") expect(lessonRow(lesson)!.title).toBe("Renamed on the way out");
    else expect(lessonRow(lesson)!.body).toContain("Written on the way out.");
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("an empty lesson opens with the cursor in its text, but not when the author is in the title by then", async ({ page }) => {
  // A slow PC: half a second until the browser draws again. The editor asks for the cursor then, not when it is made.
  await page.addInitScript(() => {
    const draw = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => setTimeout(() => draw(callback), 500) as unknown as number;
  });
  await signIn(page, "Rina");
  await draft(page, named("Cursor on opening"));
  await page.getByRole("link", { name: "First steps", exact: true }).click();
  await expect(editor(page)).toBeVisible();
  await lessonTitle(page).focus();
  await page.waitForTimeout(1_500);
  await expect(lessonTitle(page)).toBeFocused();

  await page.reload();
  await expect(editor(page)).toBeFocused();
});

test("a save that only arrives on a later try: the page that is open by then takes it", async ({ page }) => {
  await signIn(page, "Rina");
  for (const back of ["course", "lesson"] as const) {
    const course = await draft(page, named(`Late retry, ${back}`));
    const lesson = course.lessons[0]!;
    let lost = 0;
    await page.route(`**/api/my-courses/${course.id}/${lesson}`, (route) => (lost++ < 2 ? route.abort("connectionreset") : route.continue()));
    await page.getByRole("link", { name: "First steps", exact: true }).click();
    await lessonTitle(page).fill("Arrived late");
    await expect(bar(page)).toContainText("Trying again");
    await page.getByRole("link", { name: "Back to the course" }).click();
    await expect(page.getByRole("textbox", { name: "New chapter" })).toBeVisible();
    if (back === "lesson") {
      await page.getByRole("link", { name: "First steps", exact: true }).click();
      await expect(offer(page)).toBeVisible();
      await expect(offer(page)).toHaveCount(0, { timeout: 20_000 });
      await expect(lessonTitle(page)).toHaveValue("Arrived late");
    } else {
      await expect(page.getByRole("link", { name: "Arrived late", exact: true })).toBeVisible({ timeout: 20_000 });
      await stillSaves(page, course.id);
    }
    expect(lessonRow(lesson)!.title).toBe("Arrived late");
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("the offer of unsaved changes warns once the server got something newer", async ({ page, context }) => {
  await signIn(page, "Rina");
  const course = await published(page, named("Older offer"));
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByRole("textbox", { name: "Short description" }).fill("Only in this tab.");
  await page.reload();
  await expect(page.getByRole("main")).toContainText("Below is what was saved.");

  const second = await otherTab(context, course.path);
  await addChapter(second, "From the other tab");
  await second.getByRole("button", { name: "Save changes" }).click();
  await saved(second);
  await comeBack(page);
  await expect(page.getByRole("main")).toContainText("The server has something newer than these changes.");
  await expect(page.getByRole("main")).toContainText("Chapters and lessons added since then are deleted.");
});

test("a refused Publish or Unpublish leaves the bar once things went well, and says why", async ({ page, context }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Refusals"));
  await write(page, `${course.path}/${course.lessons[0]}`, "Ready.");
  await saved(page);
  await page.goto(course.path);
  await page.waitForLoadState("networkidle");
  const description = page.getByRole("textbox", { name: "Short description" });
  const publish = page.getByRole("button", { name: "Publish", exact: true });

  // Offline: the save's own reason. Back online: it saves, and the refusal is gone.
  await context.setOffline(true);
  await description.fill("Typed offline.");
  await publish.click();
  await expect(bar(page)).toContainText("Not published. Not saved yet. Trying again…");
  await context.setOffline(false);
  await saved(page);
  await expect(bar(page)).not.toContainText("Not published");

  // A save the server refuses.
  await page.route(`**/api/my-courses/${course.id}`, (route) => route.fulfill({ json: { ok: false, why: "invalid" } }));
  await description.fill("Refused.");
  await publish.click();
  await expect(bar(page)).toContainText("Not published. Not saved. Check that the course, every chapter and every lesson has a title");
  await page.unrouteAll({ behavior: "wait" });

  await description.fill("Fine again.");
  await publish.click();
  await expect(seeReaders(page)).toBeVisible();
  await page.route(`**/api/my-courses/${course.id}/published`, (route) => route.fulfill({ json: { ok: false, why: "failed" } }));
  await page.getByRole("button", { name: "Unpublish" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Unpublish" }).click();
  await expect(bar(page)).toContainText("Not unpublished.");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(bar(page)).not.toContainText("Not unpublished.");
  await saved(page);
});

test("the new course form keeps what was typed until the course is made", async ({ page }) => {
  await signIn(page, "Rina");
  const title = named("Kept form");
  await page.goto("/my-courses");
  await page.getByRole("main").getByRole("link", { name: "Write a course" }).click();
  const field = courseTitle(page);
  await field.fill(title);

  await page.goBack();
  await page.getByRole("main").getByRole("link", { name: "Write a course" }).click();
  await expect(field).toHaveValue(title);
  await page.reload();
  await expect(field).toHaveValue(title);

  await start(page).click();
  await expect(page).toHaveURL(/\/my-courses\/\d+$/);
  // Back doesn't show the form again, and a new one starts empty.
  await page.goBack();
  await expect(page).toHaveURL(/\/my-courses$/);
  await page.getByRole("main").getByRole("link", { name: "Write a course" }).click();
  await expect(field).toHaveValue("");
});

test("signing out on the new course form asks first, when something is typed", async ({ page }) => {
  await signIn(page, "Rina");
  await page.goto("/my-courses/new");
  await courseTitle(page).fill("Not a course yet");
  await signOut(page);
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("This tab keeps changes that aren't saved.");
  await question.getByRole("button", { name: "Stay here" }).click();
  await courseTitle(page).fill("");
  await signOut(page);
  await expect(account(page)).toHaveCount(0);
});

test("signing out saves a draft's last words first", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Last words"));
  const lesson = course.lessons[0]!;
  await page.goto(`${course.path}/${lesson}`);
  await page.waitForLoadState("networkidle");
  await editor(page).click();
  await page.keyboard.type("The last words.");
  // Sooner than the timer's second.
  await signOut(page);
  await expect(account(page)).toHaveCount(0);
  await inDatabase(lesson, "The last words.");
});

test("signing out with changes to a published course asks first", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await published(page, named("Sign out published"));
  await page.goto(course.lessonPath);
  await page.waitForLoadState("networkidle");
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" Not saved yet.");
  await signOut(page);
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("Sign out without saving?");
  await question.getByRole("button", { name: "Stay here" }).click();
  await expect(account(page)).toBeVisible();
  await expect(editor(page)).toContainText("Not saved yet.");
  await signOut(page);
  await question.getByRole("button", { name: "Sign out" }).click();
  await expect(account(page)).toHaveCount(0);
  expect(lessonRow(course.lesson)!.body).not.toContain("Not saved yet");
});

test("by keyboard, the focus goes on to what comes next", async ({ page }) => {
  test.setTimeout(150_000);
  await signIn(page, "Rina");
  const course = await draft(page, named("Focus"));
  const lesson = `${course.path}/${course.lessons[0]}`;
  await write(page, lesson, "Ready.");
  await saved(page);
  await page.goto(course.path);
  const publish = page.getByRole("button", { name: "Publish", exact: true });
  await press(page, publish);
  await expect(bar(page).getByRole("link", { name: "See what readers see" })).toBeFocused();
  await press(page, page.getByRole("button", { name: "Unpublish" }));
  await press(page, page.getByRole("alertdialog").getByRole("button", { name: "Unpublish" }));
  await expect(publish).toBeFocused();
  await press(page, publish);
  await expect(bar(page).getByRole("link", { name: "See what readers see" })).toBeFocused();

  page.on("dialog", (dialog) => void dialog.accept());
  for (const [path, first] of [
    [lesson, lessonTitle(page)],
    [course.path, page.getByRole("textbox", { name: /New lesson in chapter/ })],
  ] as const) {
    for (const answer of ["Use them", "Throw away"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await (path === lesson ? lessonTitle(page) : page.getByRole("textbox", { name: "Short description" })).fill(`${answer} this`);
      await page.reload();
      await expect(offer(page)).toBeVisible();
      await press(page, page.getByRole("button", { name: answer }));
      await expect(first).toBeFocused();
      await page.evaluate(() => sessionStorage.clear());
    }
  }
});

test("a screen reader is told once that a published course waits for the button", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await published(page, named("Announced"));
  await page.goto(course.lessonPath);
  await page.waitForLoadState("networkidle");
  await editor(page).click();
  await page.keyboard.type("a");
  const told = bar(page).getByRole("status");
  await expect(told).toHaveText("Changes not saved. Press Save changes to show them to readers.");
  await told.evaluate((element) => {
    Object.assign(window, { again: 0 });
    new MutationObserver(() => (window as unknown as { again: number }).again++).observe(element, { childList: true, characterData: true, subtree: true });
  });
  await page.keyboard.type("nd more", { delay: 50 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { again: number }).again)).toBe(0);
  page.once("dialog", (dialog) => void dialog.accept());
});

test("a title typed and not added yet: not Saved, and leaving asks", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Half typed"));
  const field = page.getByRole("textbox", { name: "New chapter" });
  await field.fill("Not added");
  await expect(bar(page)).toContainText("A title you typed isn't added yet.");
  await expect(bar(page)).not.toContainText("Saved");
  await page.getByRole("banner").getByRole("link", { name: "Patria Learn" }).click();
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("Leave without saving?");
  await question.getByRole("button", { name: "Stay here" }).click();
  await signOut(page);
  await expect(question).toContainText("Sign out without saving?");
  await question.getByRole("button", { name: "Stay here" }).click();
  await field.press("Enter");
  await saved(page);
  expect(chapters(course.id)).toBe(2);
});

const home = (page: Page) => page.getByRole("banner").getByRole("link", { name: "Patria Learn" });
const myCoursesCrumb = (page: Page) => page.getByRole("main").getByRole("link", { name: "My courses" });
const description = (page: Page) => page.getByRole("textbox", { name: "Short description" });

test("signing out elsewhere asks about what other pages left in the tab", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await published(page, named("Left behind"));
  const other = await draft(page, named("Another one"));
  const question = page.getByRole("alertdialog");
  const staysFor = async () => {
    await signOut(page);
    await expect(question).toContainText("This tab keeps changes that aren't saved.");
    await question.getByRole("button", { name: "Stay here" }).click();
    await expect(question).toHaveCount(0);
  };

  // A published lesson, left by a link.
  await page.goto(course.lessonPath);
  await page.waitForLoadState("networkidle");
  await editor(page).click();
  await page.keyboard.type("Left here. ");
  await home(page).click();
  await question.getByRole("button", { name: "Leave" }).click();
  await expect(question).toHaveCount(0);
  await staysFor();
  // Also from a writing page that has nothing of its own to lose.
  await page.goto(other.path);
  await staysFor();
  await page.goto(`${other.path}/${other.lessons[0]}`);
  await staysFor();

  // A half-filled new course form, after the lesson's changes were thrown away.
  await page.goto(course.lessonPath);
  await page.getByRole("button", { name: "Throw away" }).click();
  await page.goto("/my-courses/new");
  await courseTitle(page).fill("Half a course");
  await myCoursesCrumb(page).click();
  await expect(page).toHaveURL(/\/my-courses$/);
  await signOut(page);
  await question.getByRole("button", { name: "Sign out" }).click();
  await expect(account(page)).toHaveCount(0);
});

/** The site is down for these saves, until `page.unrouteAll`. */
const down = (page: Page, path: string, times = Infinity) => {
  let asked = 0;
  return page.route(`**${path}`, (route) => (route.request().method() === "PUT" && asked++ < times ? route.fulfill({ status: 502, body: "Bad gateway" }) : route.continue()));
};

/** A draft's lesson page or course page, left while its save can't get through, and opened again without loading anew. */
async function leftAndBack(page: Page, kind: "lesson" | "course", course: Awaited<ReturnType<typeof draft>>, title: string) {
  if (kind === "lesson") {
    await page.getByRole("link", { name: "Back to the course" }).click();
    await page.getByRole("link", { name: "First steps", exact: true }).click();
    await expect(lessonTitle(page)).toBeVisible();
  } else {
    await myCoursesCrumb(page).click();
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${course.path}$`));
  }
}

test("Throw away also stops the save the page left behind", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, "Rina");
  for (const kind of ["lesson", "course"] as const) {
    const title = named(`Thrown away, ${kind}`);
    const course = await draft(page, title);
    const lesson = course.lessons[0]!;
    if (kind === "lesson") await page.getByRole("link", { name: "First steps", exact: true }).click();
    const field = kind === "lesson" ? lessonTitle(page) : description(page);
    await expect(field).toBeVisible();
    const before = await field.inputValue();
    const stored = () => (kind === "lesson" ? lessonRow(lesson)!.title : courseRow(course.id)!.description);
    await down(page, kind === "lesson" ? `/api/my-courses/${course.id}/${lesson}` : `/api/my-courses/${course.id}`);
    await field.fill("Thrown away");
    await expect(bar(page)).toContainText("Trying again");
    await leftAndBack(page, kind, course, title);
    await page.getByRole("button", { name: "Throw away" }).click();
    await page.unrouteAll({ behavior: "wait" });
    // Longer than the wait for the next try.
    await page.waitForTimeout(8_000);
    expect(stored()).toBe(before);
    await expect(field).toHaveValue(before);
  }
});

test("a late save of the page's own takes the offer away, though the server's copy reads a little differently", async ({ page }) => {
  await signIn(page, "Rina");
  for (const kind of ["lesson", "course"] as const) {
    const title = named(`Own late save, ${kind}`);
    const course = await draft(page, title);
    const lesson = course.lessons[0]!;
    if (kind === "lesson") await page.getByRole("link", { name: "First steps", exact: true }).click();
    await down(page, kind === "lesson" ? `/api/my-courses/${course.id}/${lesson}` : `/api/my-courses/${course.id}`, 2);
    // The server trims a title, and gives a new chapter its number.
    if (kind === "lesson") await lessonTitle(page).fill("Spaces at the end   ");
    else await addChapter(page, "A new row");
    await expect(bar(page)).toContainText("Trying again");
    await leftAndBack(page, kind, course, title);
    await expect(offer(page)).toBeVisible();
    await expect(offer(page)).toHaveCount(0, { timeout: 20_000 });
    if (kind === "lesson") await expect(lessonTitle(page)).toHaveValue("Spaces at the end");
    else await expect(page.getByRole("heading", { name: /A new row/ })).toBeVisible();
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("a title that is half typed stays when another tab changed the course", async ({ page, context }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Half kept"));
  // In a chapter made on this visit, which a new copy of the page would draw anew.
  const field = page.getByRole("textbox", { name: /New lesson in chapter/ });
  await field.fill("Still being typed");
  const second = await otherTab(context, course.path);
  await description(second).fill("Changed in the other tab.");
  await saved(second);
  await comeBack(page);
  await expect(field).toHaveValue("Still being typed");
});

test("saves that work don't ask for the page again, however fast the typing", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Requests"));
  for (const [path, save, field] of [
    [`${course.path}/${course.lessons[0]}`, `/api/my-courses/${course.id}/${course.lessons[0]}`, lessonTitle(page)],
    [course.path, `/api/my-courses/${course.id}`, description(page)],
  ] as const) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.route(`**${save}`, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      await route.continue();
    });
    let asked = 0;
    const count = (request: { headers: () => Record<string, string>; url: () => string }) => {
      const headers = request.headers();
      if (headers.rsc && !headers["next-router-prefetch"] && new URL(request.url()).pathname === path) asked++;
    };
    page.on("request", count);
    await field.click();
    await page.keyboard.press("End");
    // Over two of the five seconds at which it saves while typing goes on.
    await page.keyboard.type(" and on and on and on and on and on and on and on and on", { delay: 200 });
    await saved(page);
    expect(asked, path).toBe(0);
    page.off("request", count);
    await page.unrouteAll({ behavior: "wait" });
  }
});

test("leaving with changes and a half-typed title says that the title isn't kept", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await published(page, named("Both"));
  await description(page).fill("Not saved yet.");
  await page.getByRole("textbox", { name: "New chapter" }).fill("Not added");
  await home(page).click();
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("This tab keeps your changes");
  await expect(question).toContainText("A title you typed isn't added yet.");
  await question.getByRole("button", { name: "Stay here" }).click();
  page.once("dialog", (dialog) => void dialog.accept());
  expect(courseRow(course.id)!.description).not.toBe("Not saved yet.");
});

test("a lesson opens with the warning about a link readers won't get", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Misleading"));
  const lesson = course.lessons[0]!;
  await page.goto(`${course.path}/${lesson}`);
  await editor(page).click();
  await page.keyboard.type("example.com");
  await page.keyboard.press("Shift+Home");
  await page.getByRole("button", { name: "Link", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a link" });
  await dialog.getByRole("textbox", { name: "Link address" }).fill("https://youtu.be/abc");
  await dialog.getByRole("button", { name: "Add link", exact: true }).click();
  await dialog.getByRole("button", { name: "Add link anyway" }).click();
  const told = page.getByRole("status").filter({ hasText: "without the link" });
  await expect(told).toBeVisible();
  await inDatabase(lesson, "youtu.be");
  await saved(page);
  await page.reload();
  // Before the first click or key.
  await expect(editor(page)).toContainText("example.com");
  await expect(told).toBeVisible();
});

/** As on a slow phone: the page can be seen and typed in, and its script comes later. Gives what lets the script in. */
async function lateScript(page: Page, path: string, { slowReact = false } = {}) {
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
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });

test("what is typed before the page's script works is kept: a new course, its page and a lesson", async ({ page }) => {
  await signIn(page, "Rina");
  const title = named("Typed early");
  let ready = await lateScript(page, "/my-courses/new");
  await courseTitle(page).pressSequentially(title);
  // Enter would send the form by the browser itself, and that loads the page anew.
  await courseTitle(page).press("Enter");
  await expect(start(page)).toBeDisabled();
  await ready();
  await expect(courseTitle(page)).toHaveValue(title);
  await start(page).click();
  await expect(page).toHaveURL(/\/my-courses\/\d+$/);
  const id = Number(page.url().split("/").at(-1));

  ready = await lateScript(page, `/my-courses/${id}`);
  await field(page, "Short description").pressSequentially("Two\nlines.");
  await ready();
  await expect(field(page, "Short description")).toHaveValue("Two lines.");
  await expect.poll(() => courseRow(id), { timeout: 20_000 }).toMatchObject({ title, description: "Two lines." });

  ready = await lateScript(page, `/my-courses/${id}`);
  await field(page, "New chapter").fill("Half a chapter");
  await field(page, "Title").fill(`${title}, renamed`);
  await field(page, "Short description").fill("Another one.");
  await ready();
  await expect.poll(() => courseRow(id), { timeout: 20_000 }).toMatchObject({ title: `${title}, renamed`, description: "Another one." });
  await expect(field(page, "New chapter")).toHaveValue("Half a chapter");
  await page.getByRole("button", { name: "Add chapter" }).click();
  await page.getByRole("textbox", { name: /New lesson in chapter/ }).fill("First steps");
  await page.getByRole("button", { name: "Add lesson" }).click();
  await expect(page.getByRole("link", { name: "First steps", exact: true })).toBeVisible({ timeout: 20_000 });
  const path = (await page.getByRole("link", { name: "First steps", exact: true }).getAttribute("href"))!;

  ready = await lateScript(page, path);
  await lessonTitle(page).fill("Second thoughts");
  await ready();
  await expect.poll(() => lessonRow(Number(path.split("/").at(-1)))!.title, { timeout: 20_000 }).toBe("Second thoughts");
  expect(real()).toEqual([]);
});

test("who types on while the page's script starts loses no letter", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Typed on"));
  const words = named("Every letter of this arrives, however long the page takes.");
  for (const name of ["Short description", "Title"]) {
    const start = await lateScript(page, course.path);
    await field(page, name).fill("");
    const typing = field(page, name).pressSequentially(words, { delay: 60 });
    await page.waitForTimeout(600);
    await start();
    await typing;
    await expect(field(page, name)).toHaveValue(words);
    await saved(page);
  }
  expect(courseRow(course.id)).toMatchObject({ title: words, description: words });
});

test("a key that makes React start again loses nothing either, and the cursor stays in the middle", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("Started twice"));
  const about = field(page, "Short description");
  await page.goto(course.path, { waitUntil: "networkidle" });
  await about.fill("Bread and salt.");
  await saved(page);
  // Right after React has put the saved text back, a key goes down: the one moment in which typing got lost.
  await page.addInitScript(() => {
    const real = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!;
    Object.defineProperty(HTMLTextAreaElement.prototype, "value", {
      ...real,
      set(next: string) {
        const before = real.get!.call(this) as string;
        real.set!.call(this, next);
        if (before === next || document.documentElement.dataset.key) return;
        document.documentElement.dataset.key = "pressed";
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => this.dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", bubbles: true }));
        port2.postMessage(0);
      },
    });
  });
  const start = await lateScript(page, course.path);
  await about.focus();
  await about.evaluate((field: HTMLTextAreaElement) => field.setSelectionRange(5, 5));
  await page.keyboard.type(", water");
  await start();
  await expect(page.locator("html")).toHaveAttribute("data-key", "pressed");
  await page.keyboard.type(", yeast");
  await expect(about).toHaveValue("Bread, water, yeast and salt.");
  await expect.poll(() => courseRow(course.id)!.description, { timeout: 20_000 }).toBe("Bread, water, yeast and salt.");
});

test("a new course that this tab still has comes back, also over what is typed early", async ({ page }) => {
  await signIn(page, "Rina");
  await page.goto("/my-courses/new", { waitUntil: "networkidle" });
  await courseTitle(page).fill("The older title");
  const ready = await lateScript(page, "/my-courses/new", { slowReact: true });
  await courseTitle(page).fill("Typed early");
  await ready();
  await expect(courseTitle(page)).toHaveValue("The older title");
});

test("a title typed early isn't sent for a lesson that can't be edited", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await draft(page, named("From a newer site"));
  const lesson = course.lessons[0]!;
  run(`UPDATE lessons SET body = '{"type":"doc","content":[{"type":"hologram"}]}', empty = false WHERE id = ${lesson}`);
  const sent: string[] = [];
  page.on("request", (request) => request.method() === "PUT" && sent.push(request.url()));
  const start = await lateScript(page, `${course.path}/${lesson}`);
  await lessonTitle(page).fill("Typed early");
  await start();
  await expect(bar(page)).toContainText("Nothing on this page can be saved.");
  await expect(lessonTitle(page)).toHaveValue("First steps");
  // Longer than a save by itself waits.
  await page.waitForTimeout(3_000);
  expect(sent).toEqual([]);
});

test("typing before the page's script works never replaces older changes that are on offer", async ({ page }) => {
  await signIn(page, "Rina");
  const course = await published(page, named("Early and older"));
  page.on("dialog", (dialog) => void dialog.accept());
  for (const [path, name] of [[course.path, "Short description"], [course.lessonPath, "Lesson title"]] as const) {
    await page.goto(path, { waitUntil: "networkidle" });
    const before = await field(page, name).inputValue();
    await field(page, name).fill("The older words");
    await expect(bar(page)).toContainText("Press Save changes");
    const start = await lateScript(page, path, { slowReact: true });
    await field(page, name).fill("Typed early");
    await start();
    await expect(page.getByText("You have changes that weren't saved")).toBeVisible();
    // Not answered yet, and the tab still has the older ones.
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Use them" }).click();
    await expect(field(page, name)).toHaveValue("The older words");
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Throw away" }).click();
    await expect(field(page, name)).toHaveValue(before);
  }
});

test("what the browser itself puts back into a field isn't taken for typing", async ({ page }) => {
  await signIn(page, "Rina");
  const { id, path } = await draft(page, named("Back and forth"));
  await page.goto(path, { waitUntil: "networkidle" });
  await field(page, "Short description").fill("The first words.");
  await expect.poll(() => courseRow(id)!.description, { timeout: 20_000 }).toBe("The first words.");
  await saved(page);
  // Out of the site and back: the browser remembers the field, and another tab wrote meanwhile.
  await page.goto("about:blank");
  run(`UPDATE courses SET description = 'Newer words.', revision = revision + 1 WHERE id = ${id}`);
  await page.goBack({ waitUntil: "networkidle" });
  await expect(field(page, "Short description")).toHaveValue("Newer words.");
  // Longer than a save by itself waits.
  await page.waitForTimeout(3_000);
  expect(courseRow(id)!.description).toBe("Newer words.");
});
