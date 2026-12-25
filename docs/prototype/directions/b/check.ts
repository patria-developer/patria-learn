/**
 * Direction B's own look at the states the shared check doesn't open: the 100-lesson course, the last lesson,
 * an empty search, a filtered list, the phone's list of lessons, and the letters in a line of lesson text.
 * `bun docs/prototype/directions/b/check.ts` writes shots/directions/b-extra-*.jpg. Needs `bun run docs`.
 */
import { close, docs, open, shoot } from "../../tools/lib";

const base = `${docs}/prototype/directions/b`;
const at = async (width: "wide" | "desk" | "phone", mode: "light" | "dark", path: string, motion = false) => {
  const context = await open(width, mode, undefined, motion);
  await context.addInitScript((mode) => localStorage.setItem("proto-mode", mode), mode);
  const page = await context.newPage();
  page.on("pageerror", (error) => console.log(`ERROR ${path}: ${error.message}`));
  await page.goto(`${base}/${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(200);
  return { context, page };
};

// Letters in a line of lesson text: every full line of every paragraph (the last line of each is left out).
for (const width of ["wide", "desk", "phone"] as const) {
  const { context, page } = await at(width, "light", "lesson.html");
  const got = await page.evaluate(() => {
    const counts: number[] = [];
    for (const p of document.querySelectorAll("#prose > p")) {
      const range = document.createRange();
      const lines = new Map<number, number>();
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (let i = 0; i < node.nodeValue!.length; i++) {
          range.setStart(node, i); range.setEnd(node, i + 1);
          const box = range.getClientRects()[0];
          if (box) { const y = Math.round((box.top + box.height / 2 - p.getBoundingClientRect().top) / parseFloat(getComputedStyle(p).lineHeight) - 0.5); lines.set(y, (lines.get(y) ?? 0) + 1); }
        }
      }
      const perLine = [...lines.values()];
      counts.push(...perLine.slice(0, -1));
    }
    const prose = document.querySelector("#prose > p")!;
    return { lines: counts.length, mean: counts.reduce((a, b) => a + b, 0) / counts.length, most: Math.max(...counts), column: prose.getBoundingClientRect().width, size: getComputedStyle(prose).fontSize };
  });
  console.log(`lesson ${width}: ${got.lines} full lines, mean ${got.mean.toFixed(1)} letters, most ${got.most}, column ${got.column}px at ${got.size}`);
  await context.close();
}

const pictures: [string, "wide" | "desk" | "phone", "light" | "dark", string][] = [
  ["long-wide", "wide", "light", "lesson.html?long=1"],
  ["long-desk-dark", "desk", "dark", "lesson.html?long=1"],
  ["long-first-phone", "phone", "light", "lesson.html?long=1&n=1"],
  ["last-desk", "desk", "light", "lesson.html?l=94"],
  ["nothing-desk", "desk", "light", "catalog.html?q=zzzz"],
  ["nothing-phone", "phone", "dark", "catalog.html?q=zzzz"],
  ["filtered-wide", "wide", "light", "catalog.html?topic=Backend&level=beginner&sort=title"],
  ["filtered-desk", "desk", "light", "catalog.html?topic=Other&sort=short"],
];
for (const [name, width, mode, path] of pictures) {
  const { context, page } = await at(width, mode, path);
  await shoot(page, `directions/b-extra-${name}.jpg`, false);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 0) console.log(`TOO WIDE ${name}: ${wide}px`);
  await context.close();
}

// The end of the last lesson.
{
  const { context, page } = await at("desk", "light", "lesson.html?l=94");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  await shoot(page, "directions/b-extra-last-end-desk.jpg", false);
  await context.close();
}

// The 100-lesson list opens at the current lesson.
{
  const { context, page } = await at("desk", "light", "lesson.html?long=1");
  console.log("long rail:", await page.evaluate(() => { const rail = document.getElementById("rail")!; const cur = rail.querySelector("[aria-current]")!.getBoundingClientRect(); const box = rail.getBoundingClientRect(); return { lessons: rail.querySelectorAll("a.choice").length, scrolled: Math.round(rail.scrollTop), currentInView: cur.top >= box.top && cur.bottom <= box.bottom, pageScrolled: scrollY }; }));
  await context.close();
}

// Phone: where the first course starts, and the list of lessons as a panel.
{
  const { context, page } = await at("phone", "light", "catalog.html");
  console.log("phone first course starts at y =", await page.evaluate(() => Math.round(document.querySelector(".row")!.getBoundingClientRect().top)));
  await context.close();
  const lesson = await at("phone", "dark", "lesson.html");
  await lesson.page.getByRole("button", { name: "Lessons, 2 of 5" }).click();
  await lesson.page.waitForTimeout(400);
  await shoot(lesson.page, "directions/b-extra-sheet-phone.jpg", false);
  console.log("sheet: focus is on", await lesson.page.evaluate(() => document.activeElement?.textContent?.trim()));
  await lesson.page.keyboard.press("Escape");
  console.log("sheet closed by Escape:", await lesson.page.evaluate(() => !(document.getElementById("sheet") as HTMLDialogElement).open));
  await lesson.context.close();
}

// Scrolled lesson: the reading line and the lesson's name in the top.
for (const width of ["desk", "phone"] as const) {
  const { context, page } = await at(width, "light", "lesson.html");
  await page.evaluate(() => scrollTo(0, 900));
  await page.waitForTimeout(300);
  await shoot(page, `directions/b-extra-scrolled-${width}.jpg`, false);
  console.log(`scrolled ${width}:`, await page.evaluate(() => ({ line: document.getElementById("readline")!.style.transform, reading: document.querySelector(".top")!.hasAttribute("data-reading") })));
  await context.close();
}

// Arabic: where the title starts in its column, and the filters with Back, with movement allowed.
{
  const { context, page } = await at("desk", "light", "catalog.html", true);
  console.log("arabic title:", await page.evaluate(() => { const a = [...document.querySelectorAll(".row h2 a")].find((each) => /[\u0600-\u06ff]/.test(each.textContent!))!; const range = document.createRange(); range.selectNodeContents(a); const text = range.getBoundingClientRect(); const box = a.getBoundingClientRect(); return { gapLeft: Math.round(text.left - box.left), gapRight: Math.round(box.right - text.right) }; }));
  await page.getByRole("link", { name: /^Backend/ }).click();
  await page.waitForTimeout(400);
  await page.getByRole("link", { name: "A to Z" }).click();
  await page.waitForTimeout(400);
  console.log("after Backend and A to Z:", new URL(page.url()).search, await page.locator(".row h2").allTextContents());
  await page.getByRole("searchbox").fill("sql");
  await page.waitForTimeout(500);
  console.log("after typing sql:", new URL(page.url()).search, await page.locator("#count").textContent());
  await page.goBack();
  await page.waitForTimeout(400);
  console.log("after Back:", new URL(page.url()).search, await page.locator("#count").textContent(), "search box:", JSON.stringify(await page.getByRole("searchbox").inputValue()));
  await page.keyboard.press("Tab");
  console.log("moving parts while allowed:", await page.evaluate(() => typeof document.startViewTransition));
  await context.close();
}
await close();
