/** What the lesson editor, the outline and their dialogs do, tried on the kit page. It needs no database. */
import { execFileSync } from "node:child_process";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { watchErrors } from "./helpers";

const errors = watchErrors();
test.afterEach(() => expect(errors).toEqual([]));

async function openEditor(page: Page) {
  await page.goto("/kit");
  const preview = page.locator("#lesson-editor .light");
  await preview.getByRole("button", { name: "Open the editor" }).click();
  const editor = preview.getByRole("textbox", { name: /Lesson text/ });
  await expect(editor).toContainText("Saving a snapshot");
  return { preview, editor };
}

/** As the browser hands over a paste, with what another app or our own editor put on the clipboard. */
const paste = (editor: Locator, data: { html?: string; pictures?: number }) =>
  editor.evaluate((element, { html, pictures = 0 }) => {
    const clipboardData = new DataTransfer();
    if (html) clipboardData.setData("text/html", html);
    for (let i = 0; i < pictures; i++) clipboardData.items.add(new File(["x"], `picture-${i}.png`, { type: "image/png" }));
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, data);

const emptyTheEditor = async (editor: Locator) => {
  await editor.click();
  await editor.press("ControlOrMeta+a");
  await editor.press("Delete");
};

test("the outline says when a title is typed but not added", async ({ page }) => {
  await page.goto("/kit");
  const outline = page.locator("#outline-editor .light");
  const note = outline.getByText("A title is typed but not added yet.");
  const chapter = outline.getByRole("textbox", { name: "New chapter" }).first();
  await expect(note).toHaveCount(0);

  await chapter.fill("  ");
  await expect(note).toHaveCount(0);
  await chapter.fill("Branches");
  await expect(note).toBeVisible();
  await chapter.press("Enter");
  await expect(note).toHaveCount(0);

  const lesson = outline.getByRole("textbox", { name: "New lesson in chapter “Getting started”" });
  await lesson.fill("Undo");
  await expect(note).toBeVisible();
  await lesson.fill("");
  await expect(note).toHaveCount(0);

  const rename = async () => {
    await outline.getByRole("button", { name: "Options for lesson “What Git is”" }).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    return outline.getByRole("textbox", { name: "New title for lesson “What Git is”" });
  };
  const title = await rename();
  await expect(title).toBeFocused();
  await expect(note).toHaveCount(0);
  await title.fill("What Git does");
  await expect(note).toBeVisible();
  await title.fill("What Git is");
  await expect(note).toHaveCount(0);
  await title.fill("What Git does");
  await title.press("Escape");
  await expect(note).toHaveCount(0);

  // Renaming the chapter as well doesn't throw away what is typed in the lesson.
  await (await rename()).fill("What Git does");
  await outline.getByRole("button", { name: "Options for chapter “Getting started”" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await outline.getByRole("textbox", { name: "New title for chapter “Getting started”" }).press("Escape");
  await expect(title).toHaveValue("What Git does");
  await expect(note).toBeVisible();
  await title.press("Escape");

  // The chapter goes with the title typed in it.
  await lesson.fill("Undo");
  await outline.getByRole("button", { name: "Options for chapter “Getting started”" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(note).toHaveCount(0);
});

test("the author is told when readers won't get a link", async ({ page }) => {
  const { preview, editor } = await openEditor(page);
  const told = preview.getByRole("status").filter({ hasText: "without the link" });
  await emptyTheEditor(editor);
  await editor.pressSequentially("example.com");
  await editor.press("Shift+Home");
  await preview.getByRole("button", { name: "Link", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a link" });
  const address = dialog.getByRole("textbox", { name: "Link address" });
  const warning = dialog.getByText("Readers will see these words without the link, because they name another site.");
  await address.fill("https://youtu.be/abc");
  await dialog.getByRole("button", { name: "Add link", exact: true }).click();
  await expect(warning).toBeVisible();
  await expect(told).toHaveCount(0);
  await address.fill("https://example.com/a");
  await expect(warning).toHaveCount(0);
  await address.fill("https://youtu.be/abc");
  await dialog.getByRole("button", { name: "Add link anyway" }).click();
  await expect(dialog).toBeHidden();
  await expect(editor.locator("a")).toHaveAttribute("href", "https://youtu.be/abc");
  await expect(told).toHaveText("Readers will see “example.com” without the link, because it names another site.");

  // Words of a link that change.
  await editor.press("End");
  await emptyTheEditor(editor);
  await paste(editor, { html: '<p><a href="https://youtu.be/abc">our video</a></p>' });
  await expect(editor.locator("a")).toHaveText("our video");
  await expect(told).toHaveCount(0);
  await editor.locator("a").dblclick({ position: { x: 4, y: 8 } });
  await editor.pressSequentially("example.com");
  await expect(told).toBeVisible();
});

test("a click beside the link, video or picture dialog keeps it", async ({ page }) => {
  const { preview, editor } = await openEditor(page);
  await editor.click();
  for (const [item, name] of [["", "Add a link"], ["YouTube video", "Add a YouTube video"], ["Image", "Add a picture"]] as const) {
    if (item) {
      await preview.getByRole("button", { name: "Add a block" }).click();
      await page.getByRole("menuitem", { name: item }).click();
    } else await preview.getByRole("button", { name: "Link", exact: true }).click();
    const dialog = page.getByRole("dialog", { name });
    await dialog.getByRole("textbox").fill("half typed");
    await page.mouse.click(5, 5);
    // Longer than it takes to close.
    await page.waitForTimeout(400);
    await expect(dialog.getByRole("textbox")).toHaveValue("half typed");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});

test("a paste from another app with the same kind of editor is tidied, our own copy is kept", async ({ page }) => {
  const { preview, editor } = await openEditor(page);
  await emptyTheEditor(editor);
  await paste(editor, { html: '<h1 data-pm-slice="0 0 []">A title</h1><p>Words</p><img src="https://example.com/a.png">' });
  await expect(editor.locator("h2")).toHaveText("A title");
  await expect(preview.getByText("A picture in what you pasted was left out.")).toBeVisible();

  await emptyTheEditor(editor);
  const own = '<h3 data-pm-slice="0 0 []">Small</h3><div data-callout="">Tip</div><img data-lesson-image="0123456789abcdef0123456789abcdef" alt="A branch"><div data-youtube="aqz-KE-bpKQ"></div>';
  await paste(editor, { html: own });
  const copied = await editor.evaluate((element) => {
    element.focus();
    const select = new KeyboardEvent("keydown", { key: "a", code: "KeyA", keyCode: 65, ctrlKey: !navigator.platform.startsWith("Mac"), metaKey: navigator.platform.startsWith("Mac"), bubbles: true, cancelable: true });
    element.dispatchEvent(select);
    const clipboardData = new DataTransfer();
    element.dispatchEvent(new ClipboardEvent("copy", { clipboardData, bubbles: true, cancelable: true }));
    return clipboardData.getData("text/html");
  });
  expect(copied).toContain("data-pm-slice");
  await emptyTheEditor(editor);
  await paste(editor, { html: copied });
  await expect(editor.locator("h3")).toHaveText("Small");
  await expect(editor.getByText("Tip")).toBeVisible();
  await expect(editor.getByRole("img", { name: "A branch" })).toBeVisible();
  await expect(editor.locator("iframe")).toHaveCount(1);
  await expect(preview.getByText("was left out")).toHaveCount(0);
});

test("of several pictures at once, the first is taken and the author is told", async ({ page }) => {
  const { editor } = await openEditor(page);
  await editor.click();
  const only = page.getByRole("dialog").getByText("Only the first picture was taken. Add the others one at a time.");
  await paste(editor, { pictures: 2 });
  await expect(page.getByRole("dialog")).toContainText("picture-0.png");
  await expect(only).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();

  await editor.evaluate((element) => {
    const dataTransfer = new DataTransfer();
    for (const name of ["one.png", "two.png"]) dataTransfer.items.add(new File(["x"], name, { type: "image/png" }));
    const at = element.getBoundingClientRect();
    element.dispatchEvent(new DragEvent("drop", { dataTransfer, clientX: at.x + 20, clientY: at.y + 20, bubbles: true, cancelable: true }));
  });
  await expect(page.getByRole("dialog")).toContainText("one.png");
  await expect(only).toBeVisible();
  await page.keyboard.press("Escape");
  await paste(editor, { pictures: 1 });
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(only).toHaveCount(0);
});

test("spaces, empty lines and line breaks take the same room while writing and reading", async ({ page }) => {
  const { editor } = await openEditor(page);
  await emptyTheEditor(editor);
  const long = "two  spaces  between  every  word  ".repeat(6);
  await editor.pressSequentially(long);
  await editor.press("Enter");
  await editor.press("Enter");
  await editor.pressSequentially("a line");
  await editor.press("Shift+Enter");
  await editor.pressSequentially("and the next");
  await editor.press("Enter");
  await editor.pressSequentially("ends with a break");
  await editor.press("Shift+Enter");
  await editor.press("Enter");
  await editor.press("Shift+Enter");
  await editor.press("Enter");
  await editor.pressSequentially("last");

  const text = (value: string) => ({ type: "text", text: value });
  const br = { type: "hardBreak" };
  const paragraph = (...content: object[]) => ({ type: "paragraph", content });
  const body = {
    type: "doc",
    content: [paragraph(text(long)), paragraph(), paragraph(text("a line"), br, text("and the next")), paragraph(text("ends with a break"), br), paragraph(br), paragraph(text("last")), paragraph()],
  };
  // The lesson page's own renderer, in the same place and so at the same width.
  const reader = execFileSync(
    "bun",
    ["-e", `const { createElement } = require("react"); const { renderToStaticMarkup } = require("react-dom/server"); const { LessonBlocks } = require("./src/lesson-blocks.tsx"); process.stdout.write(renderToStaticMarkup(createElement(LessonBlocks, { body: ${JSON.stringify(body)} })));`],
    { cwd: "packages/web", encoding: "utf8" },
  );
  const sizes = await editor.evaluate((element, markup) => {
    const of = (parent: Element) => [...parent.children].map((child) => { const { width, height } = child.getBoundingClientRect(); return { width: Math.round(width), height: Math.round(height) }; });
    const inEditor = of(element);
    // The reader gets the width the editor's text has inside its padding.
    const box = document.createElement("div");
    const style = getComputedStyle(element);
    box.style.width = `${element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)}px`;
    box.innerHTML = markup;
    element.parentElement!.append(box);
    const read = of(box.firstElementChild!);
    box.remove();
    return { inEditor, read };
  }, reader);
  // The empty line the editor keeps at the end to write in isn't on the lesson page.
  expect(sizes.read).toEqual(sizes.inEditor.slice(0, sizes.read.length));
  expect(sizes.read).toHaveLength(6);
});

test("a one-line field takes Enter and pasted line breaks as spaces", async ({ page }) => {
  await page.goto("/kit");
  const field = page.locator("#textarea .light").getByRole("textbox", { name: "Short description", exact: true });
  await field.pressSequentially("ab");
  await field.press("ArrowLeft");
  await field.press("Enter");
  await expect(field).toHaveValue("a b");
  // The cursor stayed where the space went in.
  await page.keyboard.insertText("1\n2\n\n3");
  await expect(field).toHaveValue("a 1 2  3b");
});

test("with high contrast colors, it still shows which button is on and which block is chosen", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  const { preview, editor } = await openEditor(page);
  await emptyTheEditor(editor);
  await editor.press("ControlOrMeta+b");
  await expect(preview.getByRole("button", { name: "Bold" })).toHaveCSS("outline-style", "solid");
  await expect(preview.getByRole("button", { name: "Italic" })).toHaveCSS("outline-style", "none");
  await editor.press("/");
  await expect(page.locator("[data-slash-menu] [role=option]").nth(0)).toHaveCSS("outline-style", "solid");
  await expect(page.locator("[data-slash-menu] [role=option]").nth(1)).toHaveCSS("outline-style", "none");
});
