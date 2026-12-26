/**
 * A file's whole way: from a member's PC through the editor, nginx and the image storage to a reader's downloads, and
 * who gets it. It only makes courses of a practice member and deletes them afterwards. The nightly cleanup takes the files.
 */
import { expect, test, type Page } from "@playwright/test";
import { devStack, sql, testStack } from "../scripts/lib/stack";
import { inTestStack, isSound, showIn, signIn, version, watchErrors } from "./helpers";

const run = (text: string) => sql(inTestStack ? testStack : devStack, version, text);
const title = `Files ${Math.random().toString(36).slice(2, 8)}`;
test.afterAll(() => {
  run(`DELETE FROM courses WHERE title = '${title}'`);
});
test.describe.configure({ timeout: 120_000 });
const errors = watchErrors();

type Picked = { name: string; mimeType: string; buffer: Buffer };

/** A PDF of one empty page. `size` fills it up with spaces, which a PDF may hold anywhere between its parts. */
function pdf(size = 0): Buffer {
  const start = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\n";
  const end = "trailer<</Root 1 0 R>>\n%%EOF\n";
  return Buffer.concat([Buffer.from(start), Buffer.alloc(Math.max(0, size - start.length - end.length), 0x20), Buffer.from(end)]);
}

/** A zip with these files in it, not made smaller. The site only reads the list at its end. */
function zip(files: Record<string, string>): Buffer {
  const parts: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const called = Buffer.from(name);
    const data = Buffer.from(text);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(called.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(called.length, 28);
    entry.writeUInt32LE(at, 42);
    parts.push(head, called, data);
    list.push(entry, called);
    at += 30 + called.length + data.length;
  }
  const listed = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(listed.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, listed, end]);
}

const word = { "[Content_Types].xml": "<Types/>", "word/document.xml": "<w:document/>" };
const docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** A draft course of Rina's with one lesson. Gives the numbers of both. */
function draft(lesson: string, body = '{"type":"doc","content":[{"type":"paragraph"}]}') {
  return run(`WITH c AS (INSERT INTO courses (title, description, level, topic_id, cover, author_id, author_name, status)
      SELECT '${title}', 'About files', 'Beginner', (SELECT id FROM topics WHERE NOT hidden ORDER BY position LIMIT 1), 'sky', id, name, 'draft' FROM members WHERE name = 'Rina' RETURNING id),
    h AS (INSERT INTO chapters (course_id, title, position) SELECT id, 'One', 0 FROM c RETURNING id, course_id)
    INSERT INTO lessons (chapter_id, title, position, body, empty) SELECT id, '${lesson}', 0, '${body}', true FROM h
    RETURNING (SELECT id FROM c) || ' ' || id`).split(" ") as [string, string];
}

/** Picks "File" from the toolbar's blocks and gives the browser this file. */
async function addFile(page: Page, file: Picked) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add a block" }).click();
  await page.getByRole("menuitem", { name: /^File/ }).click();
  await (await chooser).setFiles(file);
}

const names = (page: Page) => page.getByRole("textbox", { name: "The name readers see" });
/** What the editor says went wrong. Next has an alert of its own, outside the page's main part, for a new page's title. */
const alerts = (page: Page) => page.getByRole("main").getByRole("alert");
const uploads = () => run("SELECT count(*) FROM images");

test("a file goes from the editor to a reader's downloads, and is gone for readers once the course is unpublished", async ({ page, browser, baseURL }) => {
  await signIn(page, "Rina");
  const [course, lesson] = draft("With a file");
  await page.goto(`/my-courses/${course}/${lesson}`);
  await page.getByRole("textbox", { name: "Text of the lesson" }).click();

  // 2.5 MB: over what nginx lets through anywhere else.
  const sheet = pdf(2_500_000);
  await addFile(page, { name: "git-cheat-sheet.PDF", mimeType: "application/pdf", buffer: sheet });
  // The card comes with the file's own name, ready to be typed over.
  await expect(names(page)).toHaveValue("git-cheat-sheet", { timeout: 30_000 });
  await expect(names(page)).toBeFocused();
  await page.keyboard.type("Git cheat sheet: مرحبا");
  // Enter goes on in the text, and the first letter typed there stays there.
  await page.keyboard.press("Enter");
  await page.keyboard.type("After the card.");
  await expect(names(page)).toHaveValue("Git cheat sheet: مرحبا");
  await expect(page.getByRole("textbox", { name: "Text of the lesson" })).toContainText("After the card.");
  await expect(page.getByRole("main")).toContainText("PDF, 2.5 MB");

  const stored = () => run(`SELECT body->'content'->0->'attrs' FROM lessons WHERE id = ${lesson}`);
  await expect.poll(() => run(`SELECT images[1] FROM lessons WHERE id = ${lesson}`), { timeout: 20_000 }).toMatch(/^[0-9a-f]{32}$/);
  const id = run(`SELECT images[1] FROM lessons WHERE id = ${lesson}`);
  await expect.poll(() => JSON.parse(stored())).toEqual({ id, name: "Git cheat sheet: مرحبا", kind: "pdf", bytes: sheet.length });
  expect(run(`SELECT kind || ' ' || bytes || ' ' || width || ' ' || height FROM images WHERE id = '${id}'`)).toBe(`pdf ${sheet.length} 0 0`);
  await isSound(page, errors);

  // Opened again, the card is there with its name.
  await page.reload();
  await expect(names(page)).toHaveValue("Git cheat sheet: مرحبا");

  // A draft's file is for its author alone, and never shown as a picture.
  const file = `/files/${id}`;
  const context = await browser.newContext({ baseURL });
  const visitor = await context.newPage();
  expect((await context.request.get(file)).status()).toBe(404);
  expect((await page.request.get(`/images/${id}`)).status()).toBe(404);
  const own = await page.request.get(file);
  expect([own.status(), own.headers()["content-type"]]).toEqual([200, "application/pdf"]);

  // The browser sends its origin with a change; a request made by hand has to say it.
  const headers = { origin: new URL(page.url()).origin };
  expect((await page.request.put(`/api/my-courses/${course}/published`, { headers })).status()).toBe(200);
  await visitor.goto(`/courses/${course}/${lesson}`);
  const link = visitor.getByRole("link", { name: "Download Git cheat sheet: مرحبا (PDF, 2.5 MB)" });
  await expect(link).toBeVisible();
  await isSound(visitor, []);
  const [download] = await Promise.all([visitor.waitForEvent("download"), link.click()]);
  // Named as the card says, without what a file name can't hold, and with what the file really is.
  expect(download.suggestedFilename()).toBe("Git cheat sheet مرحبا.pdf");
  const arrived = await download.createReadStream();
  const pieces: Buffer[] = [];
  for await (const piece of arrived) pieces.push(piece as Buffer);
  expect(Buffer.compare(Buffer.concat(pieces), sheet)).toBe(0);

  const read = await context.request.get(await link.getAttribute("href").then((href) => href!));
  expect(read.headers()).toMatchObject({
    "content-type": "application/pdf",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
    "x-content-type-options": "nosniff",
    "cross-origin-resource-policy": "same-origin",
    "cache-control": "private, no-cache",
  });
  expect(read.headers()["content-disposition"]).toMatch(/^attachment; filename="[\x20-\x7e]+\.pdf"; filename\*=UTF-8''\S+\.pdf$/);
  const same = { headers: { "if-none-match": read.headers().etag! } };
  expect((await context.request.get(file, same)).status()).toBe(304);
  // In dark and on a phone the card fits too.
  await showIn(visitor, "dark");
  await isSound(visitor, []);
  await visitor.setViewportSize({ width: 390, height: 844 });
  await expect(link).toBeVisible();
  await isSound(visitor, []);
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(40);

  expect((await page.request.delete(`/api/my-courses/${course}/published`, { headers })).status()).toBe(200);
  expect((await context.request.get(file)).status()).toBe(404);
  expect((await context.request.get(file, same)).status()).toBe(404);
  expect((await page.request.get(file)).status()).toBe(200);
  await context.close();
  expect(errors).toEqual([]);
});

test("every kind a lesson takes can be added: from the / menu, dropped on the text, and removed again", async ({ page }) => {
  await signIn(page, "Rina");
  const [course, lesson] = draft("All kinds");
  await page.goto(`/my-courses/${course}/${lesson}`);
  const text = page.getByRole("textbox", { name: "Text of the lesson" });
  await text.click();

  const files: (Picked & { shows: string })[] = [
    { name: "tasks.docx", mimeType: docx, buffer: zip(word), shows: "Word document, 1 KB" },
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Catatan: pelajaran, ملاحظات, メモ, 📝\n"), shows: "Text, 1 KB" },
    { name: "readme.md", mimeType: "text/markdown", buffer: Buffer.from("\ufeff# Tasks\n\n1. Make a commit\n"), shows: "Markdown, 1 KB" },
    { name: "commands.csv", mimeType: "text/csv", buffer: Buffer.from("command,what it does\ngit status,=1+1\n"), shows: "CSV table, 1 KB" },
  ];
  for (const [index, file] of files.entries()) {
    // Typed, as a writer who never leaves the keyboard would.
    const chooser = page.waitForEvent("filechooser");
    await page.keyboard.type("/file");
    await expect(page.getByRole("option", { name: /^File/ })).toBeVisible();
    await page.keyboard.press("Enter");
    await (await chooser).setFiles(file);
    await expect(names(page)).toHaveCount(index + 1, { timeout: 30_000 });
    await expect(page.getByRole("main")).toContainText(file.shows);
    // The name is ready to be typed over. Enter keeps it and goes on in the text.
    await expect(names(page).last()).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(text).not.toContainText("/file");

  // Dropped on the text.
  await text.evaluate((element, bytes) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([new Uint8Array(bytes)], "dropped.pdf", { type: "application/pdf" }));
    const at = element.getBoundingClientRect();
    element.dispatchEvent(new DragEvent("drop", { dataTransfer, clientX: at.x + 20, clientY: at.bottom - 10, bubbles: true, cancelable: true }));
  }, [...pdf()]);
  await expect(names(page)).toHaveCount(5, { timeout: 30_000 });
  await expect(names(page).last()).toHaveValue("dropped");

  const kinds = () => run(`SELECT string_agg(part->'attrs'->>'kind', ' ') FROM lessons, jsonb_array_elements(body->'content') part WHERE id = ${lesson} AND part->>'type' = 'file'`);
  await expect.poll(kinds, { timeout: 20_000 }).toBe("docx txt md csv pdf");
  await isSound(page, errors);

  // The card's own button removes it, and so does the keyboard once the card is chosen. Undo brings one back.
  await page.getByRole("button", { name: "Remove the file" }).first().click();
  await expect(names(page)).toHaveCount(4);
  // Saved in between: two changes right after each other are one step to undo, as with typing.
  await expect.poll(kinds, { timeout: 20_000 }).toBe("txt md csv pdf");
  await names(page).first().focus();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Backspace");
  await expect(names(page)).toHaveCount(3);
  await expect.poll(kinds, { timeout: 20_000 }).toBe("md csv pdf");
  await page.keyboard.press("Control+z");
  await expect(names(page)).toHaveCount(4);
  await expect.poll(kinds, { timeout: 20_000 }).toBe("txt md csv pdf");

  // A card without a name says so, and the lesson still saves.
  await names(page).first().fill("");
  await expect(page.getByRole("main")).toContainText("Give the file a name.");
  await expect.poll(() => run(`SELECT body->'content'->0->'attrs'->>'name' FROM lessons WHERE id = ${lesson}`), { timeout: 20_000 }).toBe("");

  // Enter in the name of a card with another card right under it starts a line between the two. With the next card
  // chosen instead, the letter typed next would replace it.
  expect(run(`SELECT body->'content'->1->>'type' FROM lessons WHERE id = ${lesson}`)).toBe("file");
  await names(page).first().focus();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Between");
  await expect(names(page)).toHaveCount(4);
  await expect.poll(() => run(`SELECT body->'content'->1->'content'->0->>'text' FROM lessons WHERE id = ${lesson}`), { timeout: 20_000 }).toBe("Between");
  await expect.poll(kinds, { timeout: 20_000 }).toBe("txt md csv pdf");

  // A card copied from a lesson can be pasted. One that says it is larger than a lesson takes is left out: the lesson
  // could never be saved with it.
  const own = await page.locator("[data-file]").first().getAttribute("data-file");
  const pasteCard = async (bytes: number) => {
    await text.press("Control+End");
    await text.evaluate((element, html) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/html", html);
      element.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
    }, `<div data-lesson-file="${own}" data-name="Copy" data-kind="txt" data-bytes="${bytes}"></div>`);
  };
  await pasteCard(20_000_001);
  await pasteCard(999_999_999);
  await expect(page.getByRole("main")).toContainText("Saved");
  await expect(names(page)).toHaveCount(4);
  await pasteCard(20_000_000);
  await expect(names(page)).toHaveCount(5);
  await expect.poll(kinds, { timeout: 20_000 }).toBe("txt md csv pdf txt");
  expect(errors).toEqual([]);
});

test("a file a lesson doesn't take is refused in words before anything is sent, and the server refuses it too", async ({ page, request }) => {
  await signIn(page, "Rina");
  const [course, lesson] = draft("Refused");
  await page.goto(`/my-courses/${course}/${lesson}`);
  await page.getByRole("textbox", { name: "Text of the lesson" }).click();
  const before = uploads();
  const sent: string[] = [];
  page.on("request", (asked) => asked.url().includes("/api/files") && sent.push(asked.url()));
  const said = alerts(page);

  const refused: [Picked, string][] = [
    [{ name: "slides.pptx", mimeType: "application/vnd.ms-powerpoint", buffer: zip(word) }, "This kind of file can't be added."],
    [{ name: "setup.pdf.exe", mimeType: "application/octet-stream", buffer: pdf() }, "This kind of file can't be added."],
    [{ name: "page.html", mimeType: "text/html", buffer: Buffer.from("<script>alert(1)</script>") }, "This kind of file can't be added."],
    [{ name: "photo.pdf", mimeType: "application/pdf", buffer: Buffer.from("\x89PNG\r\n\x1a\n and then a picture", "latin1") }, "This file ends in .pdf, but it isn't a PDF."],
    [{ name: "page.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html>%PDF-1.4</html>") }, "This file ends in .pdf, but it isn't a PDF."],
    [{ name: "letter.docx", mimeType: docx, buffer: zip({ "notes.txt": "Not a document" }) }, "This file ends in .docx, but it isn't a Word document."],
    [{ name: "letter.docx", mimeType: docx, buffer: zip({ ...word, "word/vbaProject.bin": "macros" }) }, "This document holds macros"],
    [{ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("\ufeffnotes", "utf16le") }, "This file can't be read as text."],
    [{ name: "list.csv", mimeType: "text/csv", buffer: Buffer.from("caf\xe9,1\n", "latin1") }, "This file can't be read as text."],
    [{ name: "empty.md", mimeType: "text/markdown", buffer: Buffer.alloc(0) }, "This file is empty."],
    [{ name: "big.pdf", mimeType: "application/pdf", buffer: pdf(20_400_000) }, "This file is 20.4 MB, and the most is 20 MB."],
  ];
  for (const [file, words] of refused) {
    await addFile(page, file);
    await expect(said.filter({ hasText: words }), `${file.name}: ${words}`).toBeVisible();
    await page.getByRole("button", { name: "Close the message" }).click();
    await expect(said).toHaveCount(0);
  }
  await expect(names(page)).toHaveCount(0);
  expect(sent).toEqual([]);

  // Someone who skips the page's own check gets the same answers from the server.
  const origin = new URL(page.url()).origin;
  const send = async (from: typeof request, name: string, data: Buffer, headers: Record<string, string> = { origin }) => {
    const answer = await from.post(`/api/files?name=${encodeURIComponent(name)}`, { headers: { "content-type": "application/octet-stream", ...headers }, data });
    const body = (await answer.json().catch(() => ({}))) as { problem?: string };
    return `${answer.status()} ${body.problem ?? ""}`.trim();
  };
  expect(await send(page.request, "slides.pptx", zip(word))).toBe("415 not-allowed");
  expect(await send(page.request, "", pdf())).toBe("415 not-allowed");
  expect(await send(page.request, "photo.pdf", Buffer.from("\x89PNG\r\n\x1a\n", "latin1"))).toBe("415 not-pdf");
  expect(await send(page.request, "letter.docx", zip({ ...word, "word/vbaProject.bin": "macros" }))).toBe("415 macros");
  expect(await send(page.request, "letter.docx", Buffer.from("PK\x03\x04 and nothing more"))).toBe("415 not-docx");
  expect(await send(page.request, "notes.txt", Buffer.from("a\0b"))).toBe("415 not-text");
  // Under and over what nginx lets through.
  expect(await send(page.request, "big.pdf", pdf(20_400_000))).toBe("413 too-big");
  expect(await send(page.request, "big.pdf", pdf(22_500_000))).toMatch(/^413/);
  expect(await send(page.request, "sheet.pdf", pdf(), { origin: "http://evil.example" })).toBe("403 failed");
  expect(await send(page.request, "sheet.pdf", pdf(), {})).toBe("403 failed");
  expect(await send(request, "sheet.pdf", pdf())).toBe("401 signed-out");
  expect(uploads()).toBe(before);

  // The largest one a lesson takes does get through nginx: it is the app that looks at it and answers.
  expect(await send(page.request, "largest.pdf", Buffer.alloc(20_000_000, 0x20))).toBe("415 not-pdf");
  expect(uploads()).toBe(before);
  // Stored for real only where everything is thrown away afterwards: it would take a fifth of a practice member's room.
  if (inTestStack) expect(await send(page.request, "largest.pdf", pdf(20_000_000))).toBe("200");
});

test("a slow upload says how far it is, and can be stopped", async ({ page }) => {
  await signIn(page, "Rina");
  const [course, lesson] = draft("Slow");
  await page.goto(`/my-courses/${course}/${lesson}`);
  await page.getByRole("textbox", { name: "Text of the lesson" }).click();
  const before = uploads();

  // About half a megabyte a second, so 4 MB take long enough to look at.
  const network = await page.context().newCDPSession(page);
  await network.send("Network.enable");
  await network.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: 500_000 });
  await addFile(page, { name: "handbook.pdf", mimeType: "application/pdf", buffer: pdf(4_000_000) });
  await expect(page.getByRole("status").filter({ hasText: "Adding handbook.pdf" })).toBeVisible();
  const far = page.getByText(/^[\d.]+ (KB|MB) of 4 MB$/);
  await expect(far).toBeVisible();
  await expect.poll(async () => Number(/^([\d.]+) MB/.exec((await far.textContent()) ?? "")?.[1] ?? 0)).toBeGreaterThan(0.2);
  expect(Number(await page.getByRole("progressbar").getAttribute("value"))).toBeLessThan(4_000_000);

  // A second file has to wait for the first.
  await addFile(page, { name: "second.pdf", mimeType: "application/pdf", buffer: pdf() });
  await expect(alerts(page)).toContainText("Another file is still on its way.");

  // The text can be written on meanwhile.
  await page.getByRole("textbox", { name: "Text of the lesson" }).click();
  await page.keyboard.type("Written while the file was on its way.");

  await page.getByRole("button", { name: "Stop" }).click();
  await expect(alerts(page)).toContainText("Adding the file was stopped.");
  await expect(page.getByRole("status").filter({ hasText: "Adding handbook.pdf" })).toHaveCount(0);
  await expect(names(page)).toHaveCount(0);

  // Offline: said in words, and the same file can be picked again once the connection is back.
  await network.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await addFile(page, { name: "handbook.pdf", mimeType: "application/pdf", buffer: pdf(50_000) });
  await expect(alerts(page)).toContainText("The file didn't reach the site.");
  expect(uploads()).toBe(before);
  await network.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await addFile(page, { name: "handbook.pdf", mimeType: "application/pdf", buffer: pdf(50_000) });
  await expect(names(page)).toHaveValue("handbook", { timeout: 30_000 });
  await expect(names(page)).toBeFocused();
  await expect(alerts(page)).toHaveCount(0);

  // Someone who goes on writing while a file is on its way keeps the keyboard and their place when its card arrives.
  const text = page.getByRole("textbox", { name: "Text of the lesson" });
  const onItsWay = (name: string) => page.getByRole("status").filter({ hasText: `Adding ${name}` });
  await page.keyboard.press("Enter");
  await network.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: 500_000 });
  await addFile(page, { name: "slow.pdf", mimeType: "application/pdf", buffer: pdf(1_000_000) });
  await expect(onItsWay("slow.pdf")).toBeVisible();
  await page.keyboard.type("Typed meanwhile");
  await expect(names(page)).toHaveCount(2, { timeout: 30_000 });
  await page.keyboard.type(", and after.");
  // The sentence is whole, and the card is under it: where the file was asked for.
  await expect(text).toHaveText(/Typed meanwhile, and after\.PDF.*Remove the file$/);
  await expect(names(page).last()).toHaveValue("slow");

  // The same in another field of the page: the title keeps the keyboard, and the card keeps the name it came with.
  const heading = page.getByRole("textbox", { name: "Lesson title" });
  await addFile(page, { name: "third.pdf", mimeType: "application/pdf", buffer: pdf(1_000_000) });
  await expect(onItsWay("third.pdf")).toBeVisible();
  await heading.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" and");
  await expect(names(page)).toHaveCount(3, { timeout: 30_000 });
  await page.keyboard.type(" more");
  await expect(heading).toHaveValue("Slow and more");
  await expect(heading).toBeFocused();
  // Where it was asked for: under the sentence, above the card that was there.
  await expect.poll(() => names(page).evaluateAll((all) => all.map((one) => (one as HTMLInputElement).value))).toEqual(["handbook", "third", "slow"]);

  // A file that fails meanwhile doesn't take the keyboard either.
  await addFile(page, { name: "fourth.pdf", mimeType: "application/pdf", buffer: pdf(1_000_000) });
  await expect(onItsWay("fourth.pdf")).toBeVisible();
  await heading.click();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(alerts(page)).toContainText("Adding the file was stopped.");
  await heading.click();
  await addFile(page, { name: "slides.pptx", mimeType: "application/vnd.ms-powerpoint", buffer: Buffer.from("PK") });
  await expect(alerts(page)).toContainText("This kind of file can't be added.");

  // With everything selected while the file is on its way, its card still arrives where it was asked for.
  const order = () => names(page).evaluateAll((all) => all.map((one) => (one as HTMLInputElement).value));
  await names(page).last().focus();
  await page.keyboard.press("Enter");
  await addFile(page, { name: "fifth.pdf", mimeType: "application/pdf", buffer: pdf(1_000_000) });
  await expect(onItsWay("fifth.pdf")).toBeVisible();
  await text.press("Control+a");
  await expect.poll(order, { timeout: 30_000 }).toEqual(["handbook", "third", "slow", "fifth"]);

  // Asked for at the end, while the writer goes to the first line and writes there: the card comes at the end.
  await names(page).last().focus();
  await page.keyboard.press("Enter");
  await addFile(page, { name: "sixth.pdf", mimeType: "application/pdf", buffer: pdf(1_000_000) });
  await expect(onItsWay("sixth.pdf")).toBeVisible();
  await text.getByText("Written while the file was on its way.").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" At the top");
  await expect.poll(order, { timeout: 30_000 }).toEqual(["handbook", "third", "slow", "fifth", "sixth"]);
  await page.keyboard.type(", still.");
  await expect(text).toContainText("Written while the file was on its way. At the top, still.");

  // And a file pasted with everything selected goes to the end. Nothing that was selected is replaced by it.
  await network.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await text.press("Control+a");
  await text.evaluate((element, bytes) => {
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File([new Uint8Array(bytes)], "pasted.pdf", { type: "application/pdf" }));
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, [...pdf()]);
  await expect.poll(order, { timeout: 30_000 }).toEqual(["handbook", "third", "slow", "fifth", "sixth", "pasted"]);
  await expect(text).toContainText("Typed meanwhile, and after.");
  // The browser's own line about the upload that was sent without a connection, above, is the only one.
  expect(errors.filter((error) => !error.includes("ERR_INTERNET_DISCONNECTED"))).toEqual([]);
});
