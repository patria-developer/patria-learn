/**
 * Uses direction D's cover step the way a writer would and says what happened: drag, arrow keys, zoom, a new picture,
 * a file that is no picture, removing the picture, the default covers, saving, and the catalog afterwards.
 * Also checks the page at three widths in light and dark, and takes its pictures.
 * `bun docs/prototype/tools/try-cover.ts` ends with "all as expected" or a count.
 */
import { join } from "node:path";
import { close, docs, here, open, shoot, soundness, widths, type Mode, type Width } from "./lib";

const at = `${docs}/prototype/directions/d`;
let wrong = 0;
const say = (ok: boolean, what: string) => { if (!ok) wrong++; console.log(`${ok ? "ok  " : "WRONG"} ${what}`); };

const context = await open("desk", "light");
const page = await context.newPage();
const errors: string[] = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("request", (request) => !request.url().startsWith(docs) && !/^(data|blob):/.test(request.url()) && errors.push(`asked the internet for ${request.url()}`));
const placed = (selector: string) => page.evaluate((selector) => { const img = document.querySelector(selector) as HTMLImageElement | null; if (!img) return null; const [x, y] = img.style.objectPosition.split(" ").map(parseFloat); return { x, y, z: Number(/scale\(([\d.]+)\)/.exec(img.style.transform)?.[1] ?? 1) }; }, selector);

await page.goto(`${at}/cover.html`, { waitUntil: "networkidle" });
const first = await placed("#photo");
say(first !== null && first.z === 1.5, `Intro to Git opens with its picture at ${JSON.stringify(first)}`);
const box = (await page.locator("#frame").boundingBox())!;
console.log(`     the frame is ${Math.round(box.width)} by ${Math.round(box.height)} px`);

// Drag the picture 150 px left and 80 px up: more of its right and lower part shows.
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 - 150, box.y + box.height / 2 - 80, { steps: 8 });
await page.mouse.up();
const dragged = (await placed("#photo"))!;
say(dragged.x > first!.x && dragged.y > first!.y, `dragging left and up moves it to ${JSON.stringify(dragged)}`);
const card = await placed("#as-card img");
const row = await placed("#as-row img");
say(JSON.stringify(card) === JSON.stringify(dragged) && JSON.stringify(row) === JSON.stringify(dragged), "the card and the row beside it follow the drag");

await page.focus("#frame");
await page.keyboard.press("ArrowRight");
await page.keyboard.press("ArrowDown");
const keyed = (await placed("#photo"))!;
say(keyed.x === dragged.x - 2 && keyed.y === dragged.y - 2, `Arrow right and down move the picture right and down: ${JSON.stringify(keyed)}; said to a screen reader: ${await page.locator("#where").innerText()}`);
await page.locator("#zoom").fill("2.4");
say((await placed("#photo"))!.z === 2.4 && (await placed("#as-card img"))!.z === 2.4, "the zoom slider zooms the picture and the card");
// At the edges the picture stops.
await page.mouse.move(box.x + 100, box.y + 100);
await page.mouse.down();
await page.mouse.move(box.x + 100 + 5000, box.y + 100 + 5000, { steps: 4 });
await page.mouse.up();
const edge = (await placed("#photo"))!;
say(edge.x === 0 && edge.y === 0, `dragging far right and down stops at its left top corner: ${JSON.stringify(edge)}`);
await shoot(page, "directions/d-cover-desk-light.jpg", false);

// Another picture, an upright one.
await page.setInputFiles("#file", join(here, "data/photos/keys.jpg"));
await page.waitForFunction(() => (document.querySelector("#photo") as HTMLImageElement).src.startsWith("data:image/jpeg"));
const fresh = (await placed("#photo"))!;
const size = await page.evaluate(() => { const img = document.querySelector("#photo") as HTMLImageElement; return [img.naturalWidth, img.naturalHeight]; });
say(fresh.x === 50 && fresh.y === 50 && fresh.z === 1 && size[0] === 1000 && size[1] === 1600, `a new upright picture (${size.join(" by ")}) starts in the middle`);
await page.mouse.move(box.x + 200, box.y + 200);
await page.mouse.down();
await page.mouse.move(box.x + 260, box.y + 120, { steps: 5 });
await page.mouse.up();
const upright = (await placed("#photo"))!;
say(upright.x === 50 && upright.y > 50, `an upright picture has room up and down only: ${JSON.stringify(upright)}`);

// A file that is no picture.
await page.setInputFiles("#file", join(here, "data/photos.js"));
say((await page.locator("#problem").innerText()) === "That file is not a picture." && (await placed("#photo"))!.y === upright.y, `a script file is refused: “${await page.locator("#problem").innerText()}” and the cover stays`);
await page.setInputFiles("#file", { name: "huge.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(10_000_001) });
say(/over 10 MB/.test(await page.locator("#problem").innerText()), `a picture of 10,000,001 bytes is refused: “${await page.locator("#problem").innerText()}”`);

// Save, and look in the catalog.
await page.click("#save");
say((await page.locator("#save").innerText()) === "Saving…" && (await page.locator("#save").isDisabled()), "while it saves, the button says Saving… and cannot be pressed twice");
await page.waitForSelector("#saved a");
say(/^Saved\./.test(await page.locator("#saved").innerText()), `then: ${await page.locator("#saved").innerText()}`);
await page.click("#saved a");
await page.waitForLoadState("networkidle");
const inCatalog = await page.evaluate(() => { const card = [...document.querySelectorAll("#shelves .course")].find((el) => el.querySelector("h3")?.textContent === "Intro to Git"); const img = card?.querySelector(".cover img") as HTMLImageElement | null; return { address: location.search, data: img?.src.startsWith("data:image/jpeg") ?? false, position: img?.style.objectPosition }; });
say(inCatalog.address === "?topic=Backend" && inCatalog.data && inCatalog.position === `50% ${upright.y}%`, `the catalog (${inCatalog.address}) shows the new picture on Intro to Git at ${inCatalog.position}`);

// Remove the picture: the default covers.
await page.goto(`${at}/cover.html`, { waitUntil: "networkidle" });
say((await placed("#photo"))!.y === upright.y, "the cover step opens with what was saved");
await page.click("#remove");
say((await page.locator("#pairs").isVisible()) && (await page.locator("#default .cover").count()) === 1 && (await page.locator("#photo").isHidden()), "Remove the picture brings the default cover and the four to choose from");
await page.check('#pair-list input[value="close"]', { force: true });
say((await page.locator("#as-card .cover.close").count()) === 1 && (await page.locator("#default .cover.close").count()) === 1, "choosing another default changes the cover and the card");
await shoot(page, "directions/d-cover-default-desk-light.jpg", false);
await page.click("#save");
await page.waitForSelector("#saved a");
await page.goto(`${at}/catalog.html?topic=Backend`, { waitUntil: "networkidle" });
const plain = await page.evaluate(() => [...document.querySelectorAll("#shelves .course")].find((el) => el.querySelector("h3")?.textContent === "Intro to Git")?.querySelector(".cover")?.className);
say(plain === "cover close v0", `the catalog shows Intro to Git with that default cover (${plain})`);
await page.goto(`${at}/cover.html`, { waitUntil: "networkidle" });
await page.click("#reset");
say((await placed("#photo"))?.z === 1.5, `Put back the first cover: ${await page.locator("#saved").innerText()}`);
say(errors.length === 0, `page errors: ${errors.length}${errors.length ? " " + errors.join(" | ") : ""}`);
await context.close();

// The page itself, at three widths, in light and dark, with and without a picture.
for (const width of Object.keys(widths) as Width[]) {
  for (const mode of ["light", "dark"] as Mode[]) {
    const window = await open(width, mode);
    await window.addInitScript((mode) => localStorage.setItem("proto-mode", mode), mode);
    const tab = await window.newPage();
    for (const state of ["picture", "default"]) {
      await tab.goto(`${at}/cover.html${state === "default" ? "?course=7" : ""}`, { waitUntil: "networkidle" });
      await tab.waitForTimeout(200);
      if (mode === "light" || width === "wide") await shoot(tab, `directions/d-cover-${state}-${width}-${mode}.jpg`, false);
      const got = await soundness(tab);
      const bad = [got.tooWide > 0 && `${got.tooWide}px too wide`, got.low.length && `low contrast: ${got.low.slice(0, 5).join(", ")}`, got.cut.length && `cut letters: ${got.cut.slice(0, 4).join(", ")}`, got.small.length && `small targets: ${got.small.slice(0, 5).join(", ")}`].filter(Boolean);
      say(bad.length === 0, `cover step, ${state}, ${width} ${mode}: ${bad.length ? bad.join("; ") : "sound"}`);
    }
    await window.close();
  }
}
await close();
console.log(wrong ? `${wrong} not as expected` : "all as expected");
