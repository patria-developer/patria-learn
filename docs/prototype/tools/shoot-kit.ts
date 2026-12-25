/** One picture per part of the kit, from its section on /kit, and the whole page in pieces. `bun docs/prototype/tools/shoot-kit.ts` */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { close, here, open, shoot } from "./lib";

const parts = readdirSync(join(here, "../../packages/platform-kit/src/parts")).map((file) => file.replace(".tsx", ""));
const context = await open("desk", "light");
const page = await context.newPage();
await page.goto("/kit", { waitUntil: "networkidle" });
const missing: string[] = [];
const sizes: string[] = [];
for (const part of parts) {
  const section = page.locator(`#${part}`);
  if (!(await section.count())) {
    missing.push(part);
    continue;
  }
  // The id may be on the heading: then take what is around it.
  const box = await section.evaluate((el) => {
    const around = el.matches("section, article, div") && el.getBoundingClientRect().height > 80 ? el : (el.closest("section") ?? el.parentElement!);
    const r = around.getBoundingClientRect();
    return { x: Math.max(0, r.x + scrollX), y: r.y + scrollY, width: Math.min(1280, r.width), height: r.height };
  });
  await page.screenshot({ path: join(here, "shots/kit", `${part}.jpg`), type: "jpeg", quality: 80, fullPage: true, clip: box });
  sizes.push(`${part} ${Math.round(box.height)}`);
}
const height = await page.evaluate(() => document.documentElement.scrollHeight);
const piece = 2600;
for (let top = 0, i = 1; top < height; top += piece, i++) {
  await page.screenshot({ path: join(here, "shots/kit", `page-${String(i).padStart(2, "0")}.jpg`), type: "jpeg", quality: 70, fullPage: true, clip: { x: 0, y: top, width: 1280, height: Math.min(piece, height - top) } });
}
console.log(`${parts.length} parts, ${parts.length - missing.length} have a section on /kit. Without one: ${missing.join(", ") || "none"}`);
console.log(`page is ${height}px high, ${Math.ceil(height / piece)} pieces`);
console.log(sizes.join(" | "));
await close();
