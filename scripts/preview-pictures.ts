/**
 * `bun scripts/preview-pictures.ts [address]`: makes the four pictures a link preview shows, one for each cover, from
 * the kit's SharePicture on the /kit page of a running site. Run it again when a cover or the logo changes, and keep
 * what it writes in Git.
 */
import { join } from "node:path";
import { coverKinds } from "../packages/platform-kit/src/lib/covers";
import { root } from "./lib/stack";
import { chromium } from "@playwright/test";

const address = process.argv[2] ?? "http://127.0.0.1:4100";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: "light" });
await page.goto(new URL("/kit", address).href, { waitUntil: "networkidle" });
for (const kind of coverKinds) {
  // Alone on the page at its real size, with the site's own styles and font around it.
  await page.evaluate((kind) => {
    const picture = document.querySelector(`[data-share="${kind}"]`)!.cloneNode(true) as HTMLElement;
    picture.id = "shot";
    picture.style.cssText = "position:fixed;inset:0;z-index:2147483647";
    document.getElementById("shot")?.remove();
    document.body.append(picture);
  }, kind);
  await page.evaluate(() => document.fonts.ready);
  const file = join(root, "packages/web/src/previews", `${kind}.png`);
  const { length } = await page.locator("#shot").screenshot({ path: file });
  console.log(`${file}: ${(length / 1000).toFixed(1)} kB`);
}
await browser.close();
