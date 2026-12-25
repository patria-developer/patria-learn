/**
 * The same three measures on today's site and on each direction, so they can be compared:
 * where the first course starts on a phone, how many letters a full line of lesson text holds,
 * and how much of a 2048 px window the lesson and the catalog use (from the leftmost to the rightmost text in main).
 * `bun docs/prototype/tools/measure-directions.ts [d]` writes shots/compare.json
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { close, docs, open, shots, site } from "./lib";

const pages = {
  today: { catalog: `${site}/`, lesson: `${site}/courses/39-intro-to-git/91-your-first-commit`, course: 'a[href*="/courses/"]' },
  a: { catalog: `${docs}/prototype/directions/a/catalog.html`, lesson: `${docs}/prototype/directions/a/lesson.html`, course: 'a[href*="lesson.html"]' },
  b: { catalog: `${docs}/prototype/directions/b/catalog.html`, lesson: `${docs}/prototype/directions/b/lesson.html`, course: 'a[href*="lesson.html"]' },
  c: { catalog: `${docs}/prototype/directions/c/catalog.html`, lesson: `${docs}/prototype/directions/c/lesson.html`, course: 'a[href*="lesson.html"]' },
  d: { catalog: `${docs}/prototype/directions/d/catalog.html`, lesson: `${docs}/prototype/directions/d/lesson.html`, course: 'a[href*="lesson.html"]' },
};
// `measure-directions.ts d` measures only that one and keeps the others as they were.
const only = process.argv[2]?.split(",");
const file = join(shots, "compare.json");
const out: Record<string, any> = only && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
for (const [name, at] of Object.entries(pages)) {
  if (only && !only.includes(name)) continue;
  const row: any = {};
  // Phone: where the first course starts, and how many course titles the first screen shows whole.
  const phone = await open("phone", "light");
  let page = await phone.newPage();
  await page.goto(at.catalog, { waitUntil: "networkidle" });
  Object.assign(row, await page.evaluate((selector) => {
    const main = document.querySelector("main") ?? document.body;
    const links = [...main.querySelectorAll(selector)].filter((el) => el.checkVisibility() && (el.textContent ?? "").trim());
    const tops = links.map((el) => { let box: Element = el; while (box.parentElement && box.parentElement !== main && box.parentElement.querySelectorAll(selector).length === 1) box = box.parentElement; return { card: box.getBoundingClientRect().top, bottom: el.getBoundingClientRect().bottom }; });
    return { phoneFirstCourse: Math.round(tops[0]?.card ?? -1), phoneTitlesOnFirstScreen: new Set(tops.filter((t) => t.bottom <= innerHeight).map((t) => Math.round(t.bottom))).size, phoneCatalogLength: document.documentElement.scrollHeight };
  }, at.course));
  await phone.close();
  for (const width of ["wide", "desk"] as const) {
    const context = await open(width, "light");
    page = await context.newPage();
    for (const kind of ["catalog", "lesson"] as const) {
      await page.goto(at[kind], { waitUntil: "networkidle" });
      await page.waitForTimeout(200);
      const got = await page.evaluate(() => {
        const main = document.querySelector("main") ?? document.body;
        let left = Infinity, right = -Infinity;
        const perLine: number[] = [];
        const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const el = node.parentElement!;
          if (!node.nodeValue!.trim() || !el.checkVisibility()) continue;
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) { if (!r.width || r.top > innerHeight * 3) continue; left = Math.min(left, r.left); right = Math.max(right, r.right); }
        }
        // Letters per full line: every paragraph of running text, each line but its last.
        for (const p of main.querySelectorAll("p")) {
          if (!p.checkVisibility() || p.closest("aside, nav, header, footer, li") || (p.textContent ?? "").length < 120) continue;
          const lines = new Map<number, number>();
          const inner = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
          for (let node = inner.nextNode(); node; node = inner.nextNode()) {
            const text = node.nodeValue!;
            for (let i = 0; i < text.length; i++) { range.setStart(node, i); range.setEnd(node, i + 1); const r = range.getClientRects()[0]; if (!r) continue; const key = Math.round((r.top + r.bottom) / 2 / 6); lines.set(key, (lines.get(key) ?? 0) + 1); }
          }
          const counts = [...lines.entries()].sort((a, b) => a[0] - b[0]).map(([, n]) => n);
          perLine.push(...counts.slice(0, -1));
        }
        perLine.sort((a, b) => a - b);
        // What part of the window's width holds something in its first screen: text, pictures and filled boxes between header and footer.
        const spans: [number, number][] = [];
        for (const el of document.body.querySelectorAll("*")) {
          if (!el.checkVisibility() || el.closest("header, footer, [role=banner], [role=contentinfo]")) continue;
          const r = el.getBoundingClientRect();
          if (!r.width || r.top > innerHeight || r.bottom < 0 || r.width > innerWidth * 0.9) continue;
          const style = getComputedStyle(el);
          const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim());
          const filled = style.backgroundColor !== "rgba(0, 0, 0, 0)" && r.width < innerWidth * 0.6 && r.height < innerHeight * 0.8;
          if (own) { range.selectNodeContents(el); for (const t of range.getClientRects()) if (t.width && t.top < innerHeight) spans.push([t.left, t.right]); }
          else if (filled || el.matches("img, svg, pre, input")) spans.push([r.left, r.right]);
        }
        spans.sort((x, y) => x[0] - y[0]);
        let covered = 0, end = 0, hole = 0, first = spans[0]?.[0] ?? 0;
        for (const [l, r] of spans) { if (l > end) { if (end) hole = Math.max(hole, l - end); covered += r - l; end = r; } else if (r > end) { covered += r - end; end = r; } }
        return { filled: Math.round((covered / innerWidth) * 100), emptyLeft: Math.round(first), emptyRight: Math.round(innerWidth - end), biggestHole: Math.round(hole), used: Math.round(((right - left) / innerWidth) * 100), left: Math.round(left), right: Math.round(right), lines: perLine.length, middle: perLine[Math.floor(perLine.length / 2)], most: perLine.at(-1), textSize: parseFloat(getComputedStyle([...main.querySelectorAll("p")].find((p) => (p.textContent ?? "").length > 120 && !p.closest("aside, nav, li")) ?? main).fontSize) };
      });
      row[`${kind}-${width}`] = got;
    }
    await context.close();
  }
  out[name] = row;
  console.log(name, JSON.stringify(row));
}
writeFileSync(file, JSON.stringify(out, null, 1));
await close();
