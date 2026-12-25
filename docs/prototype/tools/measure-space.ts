/** How much of the window each page uses, and how far down the thing people came for starts. `bun docs/prototype/tools/measure-space.ts` */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { close, open, shots, signIn, widths, type Width } from "./lib";

const pages: [string, string, string?, string?][] = [
  ["catalog", "/", "article", undefined],
  ["course", "/courses/39-intro-to-git", "main ol a, main li a", undefined],
  ["lesson", "/courses/39-intro-to-git/91-your-first-commit", "main h1 ~ * p, main p", undefined],
  ["sign-in", "/sign-in", "main button", undefined],
  ["privacy", "/privacy", "main p", undefined],
  ["my-courses", "/my-courses", "main li a", "Rina"],
  ["write-course", "/my-courses/3", "main input", "Rina"],
  ["write-lesson", "/my-courses/34/84", "[contenteditable]", "Rina"],
  ["admin", "/admin", "main li", "Admin Sari"],
];
const states = new Map<string, any>();
const out: any[] = [];
for (const width of Object.keys(widths) as Width[]) {
  for (const [name, path, first, who] of pages) {
    if (who && !states.has(who)) states.set(who, await signIn(who));
    const context = await open(width, "light", who ? states.get(who) : undefined);
    const page = await context.newPage();
    await page.goto(path, { waitUntil: "networkidle" });
    const got = await page.evaluate((first) => {
      const main = document.querySelector("main")!;
      let [left, right] = [Infinity, -Infinity];
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT);
      for (let el = walker.nextNode() as Element | null; el; el = walker.nextNode() as Element | null) {
        if (!el.checkVisibility() || el.children.length) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.top > innerHeight) continue;
        left = Math.min(left, r.left);
        right = Math.max(right, r.right);
      }
      const target = first ? [...document.querySelectorAll(first)].find((el) => el.checkVisibility()) : null;
      const h1 = document.querySelector("h1");
      return { used: Math.round(right - left), left: Math.round(left), emptyRight: Math.round(innerWidth - right), firstAt: target ? Math.round(target.getBoundingClientRect().top) : null, h1At: h1 ? Math.round(h1.getBoundingClientRect().top) : null, window: [innerWidth, innerHeight] };
    }, first);
    out.push({ name, width, ...got, share: Math.round((got.used / got.window[0]) * 100) });
    console.log(`${name.padEnd(13)} ${width.padEnd(6)} uses ${String(got.used).padStart(5)}px = ${String(Math.round((got.used / got.window[0]) * 100)).padStart(3)}% of ${got.window[0]} | empty left ${got.left}, right ${got.emptyRight} | h1 at ${got.h1At}, first thing at ${got.firstAt} of ${got.window[1]}`);
    await context.close();
  }
}
writeFileSync(join(shots, "space.json"), JSON.stringify(out, null, 1));
await close();
