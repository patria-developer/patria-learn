/**
 * A picture's whole way: from a member's PC through the editor, nginx and the image storage to a reader, and who gets to
 * see it. It only makes a course of a practice member and deletes it afterwards. The nightly cleanup takes the pictures.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { devStack, sql, testStack } from "../scripts/lib/stack";
import { inTestStack, isSound, signIn, version, watchErrors } from "./helpers";

const run = (text: string) => sql(inTestStack ? testStack : devStack, version, text);
const title = `Pictures ${Math.random().toString(36).slice(2, 8)}`;
test.afterAll(() => {
  run(`DELETE FROM courses WHERE title = '${title}'`);
});
test.describe.configure({ timeout: 90_000 });
const errors = watchErrors();

/** A photo as PNG: noise can't be made small, so 1500 x 700 is about 4 MB, over nginx's usual limit. */
async function photo(page: Page, width: number, height: number) {
  const data = await page.evaluate(
    ([width, height]) => {
      const canvas = Object.assign(document.createElement("canvas"), { width, height });
      const context = canvas.getContext("2d")!;
      const pixels = context.createImageData(width!, height!);
      for (let at = 0; at < pixels.data.length; at++) pixels.data[at] = at % 4 === 3 ? 255 : Math.random() * 256;
      context.putImageData(pixels, 0, 0);
      return canvas.toDataURL("image/png").split(",")[1]!;
    },
    [width, height],
  );
  return Buffer.from(data, "base64");
}

test("a picture goes from the editor to a reader, and is gone for readers once the course is unpublished", async ({ page, browser, baseURL }) => {
  await signIn(page, "Rina");
  const [course, lesson] = run(`WITH c AS (INSERT INTO courses (title, description, level, topic_id, cover, author_id, author_name, status)
      SELECT '${title}', 'About pictures', 'Beginner', (SELECT id FROM topics WHERE NOT hidden ORDER BY position LIMIT 1), 'sky', id, name, 'draft' FROM members WHERE name = 'Rina' RETURNING id),
    h AS (INSERT INTO chapters (course_id, title, position) SELECT id, 'One', 0 FROM c RETURNING id, course_id)
    INSERT INTO lessons (chapter_id, title, position, body, empty) SELECT id, 'With a picture', 0, '{"type":"doc","content":[{"type":"paragraph"}]}', true FROM h
    RETURNING (SELECT id FROM c) || ' ' || id`).split(" ");
  const editing = `/my-courses/${course}/${lesson}`;

  await page.goto(editing);
  await page.getByRole("textbox", { name: "Text of the lesson" }).click();
  await page.getByRole("button", { name: "Add a block" }).click();
  await page.getByRole("menuitem", { name: /Image/ }).click();
  const dialog = page.getByRole("dialog");
  const file = await photo(page, 1500, 700);
  expect(file.length).toBeGreaterThan(2_000_000);
  await dialog.getByLabel("Picture file").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: file });
  await dialog.getByRole("textbox", { name: "Describe the picture" }).fill("Colored noise");
  await dialog.getByRole("textbox", { name: "Caption" }).fill("Noise in many colors");
  await dialog.getByRole("button", { name: "Add picture" }).click();
  await expect(dialog).toHaveCount(0, { timeout: 30_000 });
  const inEditor = page.getByRole("img", { name: "Colored noise" });
  await expect(inEditor).toBeVisible();
  await expect.poll(() => run(`SELECT images[1] FROM lessons WHERE id = ${lesson}`), { timeout: 20_000 }).toMatch(/^[0-9a-f]{32}$/);
  const picture = `/images/${run(`SELECT images[1] FROM lessons WHERE id = ${lesson}`)}`;
  const caption = () => run(`SELECT body->'content'->0->'attrs'->>'caption' FROM lessons WHERE id = ${lesson}`);
  await expect.poll(caption).toBe("Noise in many colors");

  // The dialog shows the caption that is there, and changes it.
  await page.reload();
  await inEditor.click();
  await page.getByRole("button", { name: "Description and caption" }).click();
  await expect(dialog.getByRole("textbox", { name: "Caption" })).toHaveValue("Noise in many colors");
  await dialog.getByRole("textbox", { name: "Caption" }).fill("ضوضاء ملونة");
  await dialog.getByRole("button", { name: "Change description and caption" }).click();
  await expect(page.locator("figcaption")).toHaveText("ضوضاء ملونة");
  await expect.poll(caption, { timeout: 20_000 }).toBe("ضوضاء ملونة");

  // A draft's picture is for its author alone.
  const context = await browser.newContext({ baseURL });
  const visitor = await context.newPage();
  expect((await context.request.get(picture)).status()).toBe(404);
  const own = await page.request.get(picture);
  expect([own.status(), own.headers()["content-type"]]).toEqual([200, "image/webp"]);

  // The browser sends its origin with a change; a request made by hand has to say it.
  const headers = { origin: new URL(page.url()).origin };
  expect((await page.request.put(`/api/my-courses/${course}/published`, { headers })).status()).toBe(200);
  await visitor.goto(`/courses/${course}/${lesson}`);
  const shown = visitor.getByRole("img", { name: "Colored noise" });
  await expect(shown).toBeVisible();
  const under = visitor.locator("figure figcaption");
  await expect(under).toHaveText("ضوضاء ملونة");
  expect(await under.evaluate((line) => getComputedStyle(line).direction)).toBe("rtl");
  await expect.poll(() => shown.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(1000);
  await isSound(visitor, []);
  const read = await context.request.get(picture);
  expect(read.headers()).toMatchObject({ "content-security-policy": "default-src 'none'; frame-ancestors 'none'; sandbox", "x-content-type-options": "nosniff", "cache-control": "private, no-cache" });
  const same = { headers: { "if-none-match": read.headers().etag! } };
  expect((await context.request.get(picture, same)).status()).toBe(304);

  expect((await page.request.delete(`/api/my-courses/${course}/published`, { headers })).status()).toBe(200);
  expect((await context.request.get(picture)).status()).toBe(404);
  expect((await context.request.get(picture, same)).status()).toBe(404);
  expect((await page.request.get(picture)).status()).toBe(200);
  await context.close();
  expect(errors).toEqual([]);
});

test("black lines on nothing can be read in dark mode, and a video that can't play here has its address, also on paper", async ({ page }) => {
  await signIn(page, "Rina");
  const { id, width, height } = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 300, height: 100 });
    canvas.getContext("2d")!.fillRect(0, 40, 300, 20);
    const body = await new Promise<Blob | null>((done) => canvas.toBlob(done));
    return (await (await fetch("/api/images", { method: "POST", body })).json()) as { id: string; width: number; height: number };
  });
  const body = JSON.stringify({ type: "doc", content: [{ type: "image", attrs: { id, alt: "A line", width, height } }, { type: "youtube", attrs: { videoId: "aqz-KE-bpKQ" } }] });
  const path = run(`WITH c AS (INSERT INTO courses (title, description, level, topic_id, cover, author_id, author_name, status, published_at)
      SELECT '${title}', 'About pictures', 'Beginner', (SELECT id FROM topics WHERE NOT hidden ORDER BY position LIMIT 1), 'sky', id, name, 'published', now() FROM members WHERE name = 'Rina' RETURNING id),
    h AS (INSERT INTO chapters (course_id, title, position) SELECT id, 'One', 0 FROM c RETURNING id, course_id)
    INSERT INTO lessons (chapter_id, title, position, body, empty, images) SELECT id, 'A drawing', 0, '${body}', false, ARRAY['${id}'] FROM h
    RETURNING '/courses/' || (SELECT id FROM c) || '/' || id`);
  await page.route(/youtube/, (route) => route.abort());
  await page.goto(path);
  const picture = page.getByRole("img", { name: "A line" });
  /** The color near the top, as it is on the screen. */
  const colorOf = async (part: Locator) => {
    const shot = (await part.screenshot()).toString("base64");
    return page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const context = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }).getContext("2d")!;
      context.drawImage(image, 0, 0);
      return [...context.getImageData(image.width / 2, 15, 1, 1).data].slice(0, 3);
    }, shot);
  };
  expect(Math.min(...(await colorOf(picture)))).toBeGreaterThan(230);
  await page.getByRole("button", { name: "Switch to dark" }).click();
  await expect.poll(() => colorOf(picture)).toEqual([255, 255, 255]);

  /** Opens the page again and keeps back what is asked from these addresses. Gives what lets it in. */
  const without = async (addresses: RegExp) => {
    let letIn = () => {};
    const waiting = new Promise<void>((resolve) => (letIn = resolve));
    await page.route(addresses, async (route) => {
      await waiting;
      await route.continue();
    });
    await page.reload({ waitUntil: "commit" });
    return letIn;
  };
  const isThere = () => picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0);
  /** The page's script draws this button. */
  const scriptRuns = () => page.getByRole("button", { name: "Switch to light" }).waitFor();
  // The picture comes after the script. Until then its place isn't a white box.
  const letPicture = await without(/\/images\/[0-9a-f]{32}/);
  await scriptRuns();
  expect(await isThere()).toBe(false);
  expect(Math.max(...(await colorOf(picture)))).toBeLessThan(100);
  letPicture();
  await expect.poll(() => colorOf(picture)).toEqual([255, 255, 255]);
  // And before it.
  const letScript = await without(/\/_next\/static\/.*\.js/);
  await expect.poll(isThere).toBe(true);
  expect(Math.max(...(await colorOf(picture)))).toBeLessThan(100);
  letScript();
  await scriptRuns();
  await expect.poll(() => colorOf(picture)).toEqual([255, 255, 255]);

  // The place of a player that hasn't loaded isn't a white box there.
  await expect.poll(async () => Math.max(...(await colorOf(page.locator("iframe"))))).toBeLessThan(100);

  const link = page.getByRole("link", { name: "Watch on YouTube", exact: true });
  await expect(link).toHaveAttribute("href", "https://youtu.be/aqz-KE-bpKQ");
  await expect(link).toHaveAttribute("rel", "nofollow noopener noreferrer");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("iframe")).toBeHidden();
  await expect(page.getByRole("link", { name: "YouTube video: https://youtu.be/aqz-KE-bpKQ", exact: true })).toBeVisible();
});

test("what isn't a picture, is too big, or comes from a stranger or another site is refused", async ({ page, request }) => {
  await signIn(page, "Rina");
  const origin = new URL(page.url()).origin;
  const small = await photo(page, 20, 20);
  const before = run("SELECT count(*) FROM images");
  const send = async (from: typeof request, data: Buffer, headers: Record<string, string> = { origin }) =>
    (await from.post("/api/images", { headers: { "content-type": "application/octet-stream", ...headers }, data })).status();

  expect(await send(page.request, Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"))).toBe(415);
  // Under and over what nginx lets through.
  expect(await send(page.request, Buffer.alloc(10_500_000, 1))).toBe(413);
  expect(await send(page.request, Buffer.alloc(12_000_000, 1))).toBe(413);
  expect(await send(page.request, small, { origin: "http://evil.example" })).toBe(403);
  expect(await send(page.request, small, {})).toBe(403);
  expect(await send(request, small)).toBe(401);
  expect(run("SELECT count(*) FROM images")).toBe(before);
});

test("a course gets a picture of its own as its cover: dropped in, placed, saved, and removed again", async ({ page }) => {
  await signIn(page, "Rina");
  const course = run(`INSERT INTO courses (title, description, level, topic_id, author_id, author_name)
    SELECT '${title}', 'About covers', 'Beginner', (SELECT min(id) FROM topics), id, name FROM members WHERE name = 'Rina' RETURNING id`);
  const cover = () => run(`SELECT cover || ' ' || coalesce(cover_image, '-') || ' ' || cover_across || ' ' || cover_down || ' ' || cover_zoom FROM courses WHERE id = ${course}`);
  const save = page.getByRole("button", { name: "Save cover" });

  await page.goto(`/my-courses/${course}`);
  await page.getByRole("link", { name: "Change the cover" }).click();
  await expect(page).toHaveURL(new RegExp(`/my-courses/${course}/cover$`));
  await page.getByRole("radio", { name: "Sky blue" }).check();
  await save.click();
  await expect.poll(cover).toBe("sky - 50 50 1");

  // Not a picture: said in words, and nothing changes.
  const file = page.getByLabel("Upload a picture", { exact: true });
  await file.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Not a picture.") });
  await expect(page.getByRole("main")).toContainText("This file can't be used.");

  const frame = page.getByRole("group", { name: "The cover picture" });
  await file.setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: await photo(page, 900, 900) });
  await expect(frame.locator("img")).toBeVisible({ timeout: 30_000 });
  await expect(frame).toBeFocused();
  // Arrow keys move it, plus zooms.
  for (const key of ["ArrowLeft", "ArrowLeft", "Shift+ArrowUp", "+"]) await page.keyboard.press(key);
  await expect(page.getByRole("main")).toContainText("Showing 54% across and 60% down, zoom 1.1.");
  // Dragged to the right, it shows more of its left side.
  const box = (await frame.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  const placed = await page.getByRole("status").filter({ hasText: "Showing" }).textContent();
  expect(Number(/Showing (\d+)% across/.exec(placed!)![1])).toBeLessThan(54);

  // Leaving now would lose it, so it asks.
  await page.getByRole("main").getByRole("link", { name: "My courses" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("The cover you picked here isn't saved yet.");
  await page.getByRole("button", { name: "Stay here" }).click();
  await save.click();
  await expect(page.getByRole("main")).toContainText("Saved.");
  await expect.poll(cover).toMatch(/^sky [0-9a-f]{32} [\d.]+ 60 1\.1$/);
  await isSound(page, errors.filter((error) => !/Failed to load resource/.test(error)));

  // Published: the button says what it does, and the change is on the catalog.
  run(`UPDATE courses SET status = 'published', published_at = now() WHERE id = ${course};
    WITH h AS (INSERT INTO chapters (course_id, title, position) VALUES (${course}, 'One', 0) RETURNING id)
    INSERT INTO lessons (chapter_id, title, position, body, empty) SELECT id, 'Words', 0, '{"type":"doc","content":[]}', false FROM h`);
  await page.reload();
  await expect(page.getByRole("main")).toContainText("Readers see the new cover as soon as you press Save changes.");
  await page.getByRole("button", { name: "Remove the picture" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(cover).toBe("sky - 50 50 1");
});
