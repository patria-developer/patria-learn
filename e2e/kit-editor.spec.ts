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
const paste = (editor: Locator, data: { html?: string; text?: string; codeEditor?: string; pictures?: number }) =>
  editor.evaluate((element, { html, text, codeEditor, pictures = 0 }) => {
    const clipboardData = new DataTransfer();
    if (html) clipboardData.setData("text/html", html);
    if (text) clipboardData.setData("text/plain", text);
    if (codeEditor) clipboardData.setData("vscode-editor-data", JSON.stringify({ version: 1, mode: codeEditor }));
    for (let i = 0; i < pictures; i++) clipboardData.items.add(new File(["x"], `picture-${i}.png`, { type: "image/png" }));
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, data);

const emptyTheEditor = async (editor: Locator) => {
  await editor.click();
  await editor.press("ControlOrMeta+a");
  await editor.press("Delete");
};

/** The blocks of the editor as short HTML, without what only the editor needs. */
const blocks = (editor: Locator) =>
  editor.evaluate((element) => {
    const copy = element.cloneNode(true) as HTMLElement;
    for (const extra of copy.querySelectorAll(".ProseMirror-trailingBreak, .ProseMirror-separator")) extra.remove();
    for (const each of copy.querySelectorAll("*")) for (const { name } of [...each.attributes]) if (name !== "href") each.removeAttribute(name);
    // The empty line at the end to write on.
    return copy.innerHTML.replace(/<p><\/p>$/, "");
  });

test("code, tables and lists from a web page arrive as they look there", async ({ page }) => {
  const { editor } = await openEditor(page);
  const arrives = async (html: string, as: string) => {
    await emptyTheEditor(editor);
    await paste(editor, { html, text: "the same as text" });
    expect(await blocks(editor)).toBe(as);
  };
  // A chat answer: the name of the language and a button to copy stand in the block.
  await arrives('<p>Run:</p><pre><div><div>bash</div><button>Copy code</button><div><code><span>npm</span> i\nnpm run dev\n</code></div></div></pre><p>Done</p>', "<p>Run:</p><pre><code>npm i\nnpm run dev</code></pre><p>Done</p>");
  await arrives('<pre><button>Copy</button><span aria-hidden="true">1</span>a = 1</pre>', "<pre><code>a = 1</code></pre>");
  await arrives("<h2>Setup<button>Copy link</button></h2>", "<h2>Setup</h2>");
  await arrives("<h2><button>What is Git?</button></h2><p>Press <button>Copy</button>.</p>", "<h2>What is Git?</h2><p>Press Copy.</p>");
  await arrives("<pre>one<br>two</pre>", "<pre><code>one\ntwo</code></pre>");
  await arrives("<pre><code><div>a = 1</div><div>b = 2</div></code></pre>", "<pre><code>a = 1\nb = 2</code></pre>");
  await arrives("<pre><code>a = 1</code><code>b = 2</code></pre>", "<pre><code>a = 1\nb = 2</code></pre>");
  await arrives("<pre><code><div>a</div><div><br></div><div>b</div></code></pre>", "<pre><code>a\n\nb</code></pre>");
  await arrives("<pre><ol><li>a</li><li>b</li></ol></pre>", "<pre><code>a\nb</code></pre>");
  // Words around the code belong to it, as in Git's own pages.
  await arrives("<pre><div><code>$</code> npm i</div><div>added 3</div></pre>", "<pre><code>$ npm i\nadded 3</code></pre>");
  await arrives("<pre><code>$ ls\n$ pwd</code><div>a.txt</div></pre>", "<pre><code>$ ls\n$ pwd\na.txt</code></pre>");
  await arrives("<ol><li>Install<div><button>Copy</button></div><pre>npm i</pre></li></ol>", "<ol><li><p>Install</p><pre><code>npm i</code></pre></li></ol>");
  await arrives("<pre>$ <code>npm i</code></pre>", "<pre><code>$ npm i</code></pre>");
  await arrives("<pre><em>git</em> <code>clone</code> [<code>--bare</code>]\n  &lt;<em>address</em>&gt;</pre>", "<pre><code>git clone [--bare]\n  &lt;address&gt;</code></pre>");
  await arrives("<table><thead><tr><th>Key</th><th>Does</th></tr></thead><tbody><tr><td><code>q</code></td><td><p>quits</p></td></tr></tbody></table>", "<p>Key | Does</p><p><code>q</code> | quits</p>");
  await arrives("<table><caption>Keys</caption><tr><td><div><p>a</p></div></td><td><code>name</code><p>Its name.</p></td><td><p>text</p><small>Default: 5</small></td><td><a href='https://a.b'><div>Card</div></a></td></tr></table>", '<p>Keys</p><p>a | <code>name</code> Its name. | text Default: 5 | <a href="https://a.b">Card</a></p>');
  await arrives("<table><tr><td>Key</td><td>Does</td></tr><tr><td><ul><li>kept</li></ul></td><td>too</td></tr></table>", "<p>Key | Does</p><ul><li><p>kept</p></li></ul><p>too</p>");
  // Our own copy keeps its empty lines at the end.
  await arrives('<pre data-pm-slice="0 0 []"><code>a\n\n\n</code></pre>', "<pre><code>a\n\n\n</code></pre>");
  // Changed code on GitHub, and a gist: the numbers of the lines are cells.
  await arrives('<table><thead><tr><th>Line number</th><th>Line number</th><th>Change</th></tr></thead><tr><td colspan=3>@@ -1 +1,2 @@</td></tr><tr><td class="diff-line-number"><code>1</code></td><td class="diff-line-number"><code>1</code></td><td><code><div>if (a) {\n</div></code></td></tr><tr><td class="diff-line-number"></td><td class="diff-line-number"><code>2</code></td><td><code><div>+  b();</div></code></td></tr></table>', "<pre><code>if (a) {\n+  b();</code></pre>");
  await arrives('<table><tr><td data-line-number="1"></td><td>if (a) {</td></tr><tr><td data-line-number="2"></td><td>  b();</td></tr></table>', "<pre><code>if (a) {\n  b();</code></pre>");
  await arrives("<table><tr><td>7</td><td><code>rwx</code></td></tr><tr><td>6</td><td><code>rw-</code></td></tr></table>", "<p>7 | <code>rwx</code></p><p>6 | <code>rw-</code></p>");
  await arrives("<p>Write <code>a **b** _c_</code> for 2 **3** `4`</p>", "<p>Write <code>a **b** _c_</code> for 2 **3** `4`</p>");
  // As Google Docs writes an empty line.
  await arrives("<p>one</p><br><br><p>two</p>", "<p>one</p><p>two</p>");
  await arrives("<ul><li>one<br>two<ul><li>deeper</li></ul></li></ul>", "<ul><li><p>one<br>two</p><ul><li><p>deeper</p></li></ul></li></ul>");
});

const readme = "# Setup\n\nRun **this**, [then](https://example.com) or [not](javascript:alert(1)):\n\n```bash\nnpm i\n\n# start\nnpm run dev\n```\n\n- one\n  - deeper\n- two\n\n| Key | Does |\n| --- | --- |\n| q | quits |";
const asText = "<p># Setup</p><p>Run **this**, [then](https://example.com) or [not](javascript:alert(1)):</p><p>```bash</p><p>npm i</p><p># start</p><p>npm run dev</p><p>```</p><p>- one</p><p>  - deeper</p><p>- two</p><p>| Key | Does |</p><p>| --- | --- |</p><p>| q | quits |</p>";
const asBlocks = '<h2>Setup</h2><p>Run <strong>this</strong>, <a href="https://example.com">then</a> or not:</p><pre><code>npm i\n\n# start\nnpm run dev</code></pre><ul><li><p>one</p><ul><li><p>deeper</p></li></ul></li><li><p>two</p></li></ul><p>Key | Does</p><p>q | quits</p>';

test("pasted text stays as it is, and Markdown becomes blocks when the author asks", async ({ page }) => {
  const { preview, editor } = await openEditor(page);
  const offer = preview.getByRole("button", { name: "Turn it into blocks" });
  const start = async (data: Parameters<typeof paste>[1]) => {
    await emptyTheEditor(editor);
    // What follows within half a second is undone together with it.
    await page.waitForTimeout(600);
    await paste(editor, data);
  };

  // Code keeps each of its signs, and only gets the offer when it could be Markdown.
  const code = 'def __init__(self, **kw):\n  grep(".*x.*", "**/a/**")  # `now`';
  await start({ text: code });
  expect(await blocks(editor)).toBe('<p>def __init__(self, **kw):</p><p>  grep(".*x.*", "**/a/**")  # `now`</p>');
  await start({ text: "const a = 1;" });
  await expect(offer).toHaveCount(0);

  await start({ text: readme.replaceAll("\n", "\r\n") });
  expect((await blocks(editor)).replace(/<a href="[^"]*">|<\/a>/g, "")).toBe(asText);
  await expect(offer).toBeVisible();
  await offer.click();
  expect(await blocks(editor)).toBe(asBlocks);
  await expect(offer).toHaveCount(0);
  await expect(editor).toBeFocused();
  // One step back brings the text again, and one more takes it away.
  await editor.press("ControlOrMeta+z");
  expect((await blocks(editor)).replace(/<a href="[^"]*">|<\/a>/g, "")).toBe(asText);
  await editor.press("ControlOrMeta+z");
  expect(await blocks(editor)).toBe("");

  // From VS Code everything comes as code.
  await start({ html: "<div><span># Setup</span></div>", text: readme, codeEditor: "markdown" });
  expect(await blocks(editor)).toBe(`<pre><code>${readme}</code></pre>`);
  await offer.click();
  expect(await blocks(editor)).toBe(asBlocks);

  // HTML that says what is what is taken at its word, and in a block of code there is nothing to offer.
  await start({ html: "<h2>A</h2><p>**b**</p>", text: readme });
  expect(await blocks(editor)).toBe("<h2>A</h2><p>**b**</p>");
  await expect(offer).toHaveCount(0);
  await emptyTheEditor(editor);
  await editor.pressSequentially("``` ");
  await paste(editor, { text: readme });
  expect(await blocks(editor)).toBe(`<pre><code>${readme}</code></pre>`);
  await expect(offer).toHaveCount(0);
});

test("the offer is about the pasted text alone, wherever that is by then", async ({ page }) => {
  const { preview, editor } = await openEditor(page);
  const offer = preview.getByRole("button", { name: "Turn it into blocks" });
  await emptyTheEditor(editor);
  await editor.pressSequentially("Use  here");
  for (let i = 0; i < 5; i++) await editor.press("ArrowLeft");
  await paste(editor, { text: "`git **log**`" });
  expect(await blocks(editor)).toBe("<p>Use `git **log**` here</p>");
  await editor.pressSequentially(" right");
  await editor.press("ControlOrMeta+Home");
  await editor.pressSequentially("Do: ");
  await offer.click();
  expect(await blocks(editor)).toBe("<p>Do: Use <code>git **log**</code> right here</p>");

  // Changed since, closed, or something else pasted.
  await emptyTheEditor(editor);
  await paste(editor, { text: "a **b**" });
  await expect(offer).toBeVisible();
  await editor.press("Backspace");
  await expect(offer).toHaveCount(0);
  await paste(editor, { text: "a **b**" });
  await preview.getByRole("button", { name: "Close the message" }).click();
  await expect(offer).toHaveCount(0);
  await paste(editor, { text: "a **b**" });
  await expect(offer).toBeVisible();
  await paste(editor, { text: "words" });
  await expect(offer).toHaveCount(0);

  // A picture that the author put between the lines isn't lost, nor is a link on one of the words.
  await emptyTheEditor(editor);
  await paste(editor, { text: "a **b**\nc" });
  await editor.press("ArrowLeft");
  await paste(editor, { html: '<div data-youtube="aqz-KE-bpKQ" data-pm-slice="0 0 []"></div>' });
  await expect(offer).toHaveCount(0);
  await emptyTheEditor(editor);
  await paste(editor, { text: "**b** link" });
  await editor.press("ControlOrMeta+Shift+ArrowLeft");
  await editor.press("ControlOrMeta+i");
  await expect(offer).toHaveCount(0);

  // Over a part of a paragraph and of a list: what is left of both is the author's.
  await emptyTheEditor(editor);
  await editor.pressSequentially("alpha");
  await editor.press("Enter");
  await editor.pressSequentially("- beta");
  await editor.press("Enter");
  await editor.pressSequentially("gamma");
  // From the middle of "beta" back to the middle of "alpha". Set in the page and not with the arrow keys: how many
  // presses it takes to get from a list into the paragraph before it differs between Windows and Linux.
  await editor.evaluate(async (root) => {
    const text = (words: string) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.textContent === words) return node;
      throw new Error(`No text "${words}" in the editor.`);
    };
    getSelection()!.setBaseAndExtent(text("beta"), 2, text("alpha"), 2);
    // The editor takes the selection over when the browser tells it, which is after this.
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  await paste(editor, { text: "**b** c" });
  expect(await blocks(editor)).toBe("<p>al**b** cta</p><ul><li><p>gamma</p></li></ul>");
  if (await offer.isVisible()) await offer.click();
  expect((await editor.innerText()).replace(/[\s*]/g, "")).toBe("albctagamma");

  // An address becomes a link by itself, before and after.
  await emptyTheEditor(editor);
  await paste(editor, { text: "**See** https://example.com/x." });
  await expect(editor.getByRole("link")).toHaveText("https://example.com/x");
  await offer.click();
  expect(await blocks(editor)).toBe('<p><strong>See</strong> <a href="https://example.com/x">https://example.com/x</a>.</p>');

  // Steps stay text too until then.
  await emptyTheEditor(editor);
  await paste(editor, { text: "1. **Open** `a`\n2. Close" });
  expect(await blocks(editor)).toBe("<p>1. **Open** `a`</p><p>2. Close</p>");
  await offer.click();
  expect(await blocks(editor)).toBe("<ol><li><p><strong>Open</strong> <code>a</code></p></li><li><p>Close</p></li></ol>");

  // What comes from VS Code as a block of code lands behind the paragraph the cursor is in.
  for (const [start, before] of [
    ["- a", "<ul><li><p>a</p>"],
    ["## A title", "<h2>A title</h2>"],
    ["words", "<p>words</p>"],
  ] as const) {
    await emptyTheEditor(editor);
    await editor.pressSequentially(start);
    await paste(editor, { html: "<div>## B</div>", text: "## B\n\n**c**", codeEditor: "markdown" });
    await expect(editor.locator("pre")).toHaveText("## B\n\n**c**");
    await offer.click();
    await expect(editor.locator("pre")).toHaveCount(0);
    expect((await blocks(editor)).startsWith(`${before}<h2>B</h2><p><strong>c</strong></p>`), await blocks(editor)).toBe(true);
  }

  await emptyTheEditor(editor);
  await paste(editor, { text: "# A\n\n![A branch](https://example.com/a.png) and **words**" });
  await offer.click();
  expect(await blocks(editor)).toBe("<h2>A</h2><p>A branch and <strong>words</strong></p>");
  await expect(preview.getByText("A picture in what you pasted was left out.")).toBeVisible();
});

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
    await outline.getByRole("button", { name: "Rename lesson “What Git is”" }).click();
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
  await outline.getByRole("button", { name: "Rename chapter “Getting started”" }).click();
  await outline.getByRole("textbox", { name: "New title for chapter “Getting started”" }).press("Escape");
  await expect(title).toHaveValue("What Git does");
  await expect(note).toBeVisible();
  await title.press("Escape");

  // The chapter goes with the title typed in it.
  await lesson.fill("Undo");
  await outline.getByRole("button", { name: "Delete chapter “Getting started”" }).click();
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
    await expect(dialog.getByRole("textbox").first()).toBeVisible();
    await dialog.getByRole("textbox").first().fill("half typed");
    await page.mouse.click(5, 5);
    // Longer than it takes to close.
    await page.waitForTimeout(400);
    await expect(dialog.getByRole("textbox").first()).toHaveValue("half typed");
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

test("a picture's caption is shown, changed in its dialog, and copied with the picture", async ({ page }) => {
  const { preview, editor } = await openEditor(page);
  await emptyTheEditor(editor);
  await paste(editor, { html: '<img data-lesson-image="0123456789abcdef0123456789abcdef" alt="A branch" data-caption="Before">' });
  const caption = editor.locator("figcaption");
  await expect(caption).toHaveText("Before");

  await editor.getByRole("img", { name: "A branch" }).click();
  await preview.getByRole("button", { name: "Description and caption" }).click();
  const dialog = page.getByRole("dialog", { name: "Change the description and caption" });
  await expect(dialog.getByRole("textbox", { name: "Caption" })).toHaveValue("Before");
  await dialog.getByRole("textbox", { name: "Caption" }).fill("  Two   branches ");
  await dialog.getByRole("button", { name: "Change description and caption" }).click();
  await expect(caption).toHaveText("Two branches");

  const copied = await editor.evaluate((element) => {
    const clipboardData = new DataTransfer();
    element.dispatchEvent(new ClipboardEvent("copy", { clipboardData, bubbles: true, cancelable: true }));
    return clipboardData.getData("text/html");
  });
  expect(copied).toContain('data-caption="Two branches"');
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
