/**
 * Takes pictures of pages in light, dark and at phone width, to look at before calling a page done.
 * `bun scripts/shoot.ts <address> <name>` writes to docs/screens/, which isn't committed.
 */
import { chromium } from "@playwright/test";

const [address, name] = process.argv.slice(2);
if (!address || !name) throw new Error("Use: bun scripts/shoot.ts <address> <name>");

const browser = await chromium.launch();
for (const [label, mode, width] of [
  ["light", "light", 1280],
  ["dark", "dark", 1280],
  ["phone-light", "light", 390],
  ["phone-dark", "dark", 390],
] as const) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: "reduce" });
  await page.addInitScript((mode) => localStorage.setItem("mode", mode), mode);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.goto(address, { waitUntil: "networkidle" });
  const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.screenshot({ path: `docs/screens/${name}-${label}.png`, fullPage: true });
  console.log(`${name}-${label}: ${tooWide > 0 ? `${tooWide}px too wide` : "fits"}, ${errors.length} errors ${errors.join(" | ")}`);
  await page.close();
}
await browser.close();
