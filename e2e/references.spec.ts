/**
 * A card that leads to another site: from the writer's dialog to a reader's lesson, on screen and on paper, and what
 * can't be such a card. It only makes a course of a practice member and deletes it afterwards.
 */
import { expect, test, type Page } from "@playwright/test";
import { devStack, sql, testStack } from "../scripts/lib/stack";
import { inTestStack, isSound, showIn, signIn, version, watchErrors } from "./helpers";

const run = (text: string) => sql(inTestStack ? testStack : devStack, version, text);
const title = `Cards ${Math.random().toString(36).slice(2, 8)}`;
test.afterAll(() => {
  run(`DELETE FROM courses WHERE title = '${title}'`);
});
test.describe.configure({ timeout: 120_000 });
const errors = watchErrors();

/** A draft course of Rina's with one lesson. Gives the numbers of both. */
function draft(lesson: string) {
  return run(`WITH c AS (INSERT INTO courses (title, description, level, topic_id, cover, author_id, author_name, status)
      SELECT '${title}', 'About cards', 'Beginner', (SELECT id FROM topics WHERE NOT hidden ORDER BY position LIMIT 1), 'sky', id, name, 'draft' FROM members WHERE name = 'Rina' RETURNING id),
    h AS (INSERT INTO chapters (course_id, title, position) SELECT id, 'One', 0 FROM c RETURNING id, course_id)
    INSERT INTO lessons (chapter_id, title, position, body, empty) SELECT id, '${lesson}', 0, '{"type":"doc","content":[{"type":"paragraph"}]}', true FROM h
    RETURNING (SELECT id FROM c) || ' ' || id`).split(" ") as [string, string];
}
const cards = (lesson: string) => JSON.parse(run(`SELECT coalesce(jsonb_agg(part->'attrs'), '[]') FROM lessons, jsonb_array_elements(body->'content') part WHERE id = ${lesson} AND part->>'type' = 'reference'`)) as object[];

async function openLesson(page: Page, name: string) {
  await signIn(page, "Rina");
  const [course, lesson] = draft(name);
  await page.goto(`/my-courses/${course}/${lesson}`);
  const text = page.getByRole("textbox", { name: "Text of the lesson" });
  await text.click();
  return { course, lesson, text };
}

test("a card goes from the / menu to a reader, who sees where it leads on screen and on paper", async ({ page, browser, baseURL }) => {
  const { course, lesson, text } = await openLesson(page, "With a card");
  // Typed, as a writer who never leaves the keyboard would.
  await page.keyboard.type("/reference");
  await expect(page.getByRole("option", { name: /^Reference/ })).toBeVisible();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Add a reference" });
  const address = dialog.getByRole("textbox", { name: "Web address" });
  const name = dialog.getByRole("textbox", { name: "Title" });
  const add = dialog.getByRole("button", { name: "Add reference" });
  await expect(address).toBeFocused();

  // Nothing filled in, a script, and a name in front of the site: each says what to do, and the dialog stays.
  await add.click();
  await expect(dialog.getByText("Use a web address, such as https://example.com.")).toBeVisible();
  await expect(dialog.getByText("Give the reference a title.")).toBeVisible();
  await name.fill("Pro Git");
  for (const wrong of ["javascript:alert(1)", "https://bank.com@evil.example/", "mailto:rina@practice.example", "not an address"]) {
    await address.fill(wrong);
    await add.click();
    await expect(address, wrong).toHaveAttribute("aria-invalid", "true");
  }
  // Words with the address of another site than the one the card leads to.
  await address.fill("evil.example/book");
  await name.fill("https://git-scm.com");
  await add.click();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(address).not.toHaveAttribute("aria-invalid", "true");
  await expect(dialog.getByText("These words hold the address of another site.")).toBeVisible();
  await isSound(page, errors);

  await address.fill("git-scm.com/book");
  await name.fill("Pro Git");
  await dialog.getByRole("combobox", { name: "What it is" }).click();
  await page.getByRole("option", { name: "Documentation" }).click();
  await dialog.getByRole("textbox", { name: "Description" }).fill("The whole book, free to read.");
  await page.keyboard.press("Tab");
  await add.click();
  await expect(dialog).toBeHidden();
  await expect(text).toBeFocused();
  await page.keyboard.type("After the card.");
  await expect(text).toContainText("Documentation, git-scm.com");
  await expect(text).not.toContainText("/reference");
  await expect.poll(() => cards(lesson), { timeout: 20_000 }).toEqual([{ url: "https://git-scm.com/book", title: "Pro Git", description: "The whole book, free to read.", kind: "docs" }]);
  await isSound(page, errors);

  // Opened again, the card is there.
  await page.reload();
  await expect(text).toContainText("Documentation, git-scm.com");

  const headers = { origin: new URL(page.url()).origin };
  expect((await page.request.put(`/api/my-courses/${course}/published`, { headers })).status()).toBe(200);
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const visitor = await context.newPage();
  await visitor.goto(`/courses/${course}/${lesson}`);
  const link = visitor.getByRole("link", { name: "Pro Git" });
  await expect(link).toHaveAttribute("href", "https://git-scm.com/book");
  await expect(link).toHaveAttribute("rel", "nofollow noopener noreferrer");
  await expect(link).toHaveAccessibleDescription("Documentation, git-scm.com");
  const main = visitor.getByRole("main");
  await expect(main.getByText("git-scm.com", { exact: true })).toBeVisible();
  await expect(main.getByText("https://git-scm.com/book")).toBeHidden();
  await visitor.emulateMedia({ media: "print" });
  await expect(main.getByText("https://git-scm.com/book")).toBeVisible();
  await context.close();

  const reading = await browser.newContext({ baseURL });
  const reader = await reading.newPage();
  await reader.goto(`/courses/${course}/${lesson}`);
  await isSound(reader, []);
  await showIn(reader, "dark");
  await isSound(reader, []);
  for (const width of [390, 320]) {
    await reader.setViewportSize({ width, height: 844 });
    await isSound(reader, []);
  }
  // The whole card is the link, also beside its words.
  const card = (await reader.getByRole("link", { name: "Pro Git" }).locator("xpath=ancestor::div[2]").boundingBox())!;
  const pressed = await reader.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest("a")?.href, [card.x + card.width - 6, card.y + card.height - 6]);
  expect(pressed).toBe("https://git-scm.com/book");
  expect(card.height).toBeGreaterThanOrEqual(44);
  await reading.close();
  expect(errors).toEqual([]);
});

test("a card is changed and removed, and an address that isn't a YouTube video can go in as one", async ({ page }) => {
  const { lesson, text } = await openLesson(page, "A video elsewhere");
  await page.keyboard.type("/youtube");
  await page.keyboard.press("Enter");
  const video = page.getByRole("dialog", { name: "Add a YouTube video" });
  const instead = video.getByRole("button", { name: "Add a reference instead" });
  const link = video.getByRole("textbox", { name: "YouTube link" });
  // Something that isn't an address can't be a card either.
  await link.fill("my video");
  await video.getByRole("button", { name: "Add video" }).click();
  await expect(video.getByText("That isn't a YouTube video link.")).toBeVisible();
  await expect(instead).toHaveCount(0);
  await link.fill("https://vimeo.com/76979871");
  await instead.click();

  // The address and the kind are filled in, so the title is what is left.
  const adding = page.getByRole("dialog", { name: "Add a reference" });
  await expect(adding.getByRole("textbox", { name: "Web address" })).toHaveValue("https://vimeo.com/76979871");
  await expect(adding.getByRole("combobox", { name: "What it is" })).toContainText("Video");
  await expect(adding.getByRole("textbox", { name: "Title" })).toBeFocused();
  await page.keyboard.type("Branches in ten minutes");
  await page.keyboard.press("Enter");
  await expect(adding).toBeHidden();
  const card = { url: "https://vimeo.com/76979871", title: "Branches in ten minutes", description: "", kind: "video" };
  await expect.poll(() => cards(lesson), { timeout: 20_000 }).toEqual([card]);
  // Nothing of that site is loaded, not even while writing.
  await expect(text.locator("iframe")).toHaveCount(0);

  // A press chooses the card and doesn't follow it. Enter opens its words, as with a picture.
  const here = page.url();
  await text.getByText("Branches in ten minutes").click({ force: true });
  await expect(page.getByRole("button", { name: "Change the reference" })).toBeVisible();
  expect(page.url()).toBe(here);
  await page.keyboard.press("Enter");
  const changing = page.getByRole("dialog", { name: "Change the reference" });
  await changing.getByRole("textbox", { name: "Title" }).fill("Branches in nine minutes");
  await changing.getByRole("button", { name: "Change reference" }).click();
  await expect(changing).toBeHidden();
  await expect.poll(() => cards(lesson), { timeout: 20_000 }).toEqual([{ ...card, title: "Branches in nine minutes" }]);

  await text.getByText("Branches in nine minutes").click({ force: true });
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect.poll(() => cards(lesson), { timeout: 20_000 }).toEqual([]);

  // A playlist is on YouTube and isn't a video, so nothing says it is one: the author picks what it is.
  await text.click();
  await page.keyboard.type("/youtube");
  await page.keyboard.press("Enter");
  await link.fill("https://www.youtube.com/playlist?list=PL123");
  await video.getByRole("button", { name: "Add video" }).click();
  await expect(video.getByText("Only single YouTube videos play inside a lesson.")).toBeVisible();
  await instead.click();
  await adding.getByRole("textbox", { name: "Title" }).fill("Git, from the start");
  const kind = adding.getByRole("combobox", { name: "What it is" });
  await expect(kind).toContainText("Choose one");
  await adding.getByRole("button", { name: "Add reference" }).click();
  await expect(kind).toHaveAttribute("aria-invalid", "true");
  await kind.click();
  await page.getByRole("option", { name: "Video" }).click();
  await adding.getByRole("button", { name: "Add reference" }).click();
  await expect(adding).toBeHidden();
  await expect.poll(() => cards(lesson), { timeout: 20_000 }).toEqual([{ url: "https://www.youtube.com/playlist?list=PL123", title: "Git, from the start", description: "", kind: "video" }]);
  expect(errors).toEqual([]);
});

test("a pasted card is looked at like one that is typed", async ({ page }) => {
  const { lesson, text } = await openLesson(page, "Pasted");
  const paste = (html: string) =>
    text.evaluate((element, html) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/html", html);
      element.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
    }, html);
  const card = (address: string, words: string, more = "") => `<div data-lesson-reference="" data-url="${address}" data-title="${words}" data-description="" data-kind="docs" ${more}></div>`;
  // As it is copied from a lesson, with a plain attribute that must not take the place of the checked one.
  await paste(
    `<p data-pm-slice="0 0 []">Before</p>${card("javascript:alert(1)", "A script")}${card("https://evil.example/", "https://git-scm.com")}${card("https://git-scm.com/book", "Pro Git", 'url="javascript:alert(1)" title="https://bank.com" kind="x"')}<p>Behind</p>`,
  );
  await expect(text).toContainText("Behind");
  await expect(text).toContainText("Documentation, git-scm.com");
  await expect.poll(() => cards(lesson), { timeout: 20_000 }).toEqual([{ url: "https://git-scm.com/book", title: "Pro Git", description: "", kind: "docs" }]);
  await expect(text).not.toContainText("A script");
  expect(errors).toEqual([]);
});

test("the server takes no card with an address that isn't safe, or words with the address of another site", async ({ page }) => {
  const { course, lesson } = await openLesson(page, "Sent by hand");
  const headers = { origin: new URL(page.url()).origin };
  const before = run(`SELECT body FROM lessons WHERE id = ${lesson}`);
  const good = { url: "https://git-scm.com/book", title: "Pro Git", description: "", kind: "docs" };
  const revision = Number(run(`SELECT revision FROM lessons WHERE id = ${lesson}`));
  const save = async (attrs: object) => {
    const body = { type: "doc", content: [{ type: "reference", attrs }] };
    return (await page.request.put(`/api/my-courses/${course}/${lesson}`, { headers, data: { title: "Sent by hand", body, revision, save: crypto.randomUUID(), by: "hand" } })).status();
  };
  for (const wrong of [{ url: "javascript:alert(1)" }, { url: "https://bank.com@evil.example/" }, { url: "data:text/html,x" }, { url: "https://evil.example/", title: "https://git-scm.com" }, { kind: "script" }]) {
    expect(await save({ ...good, ...wrong }), JSON.stringify(wrong)).toBe(422);
  }
  expect(run(`SELECT body FROM lessons WHERE id = ${lesson}`)).toBe(before);
  expect(await save(good)).toBe(200);
  expect(cards(lesson)).toEqual([good]);
});
