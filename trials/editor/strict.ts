/** React StrictMode on the development server: `bunx vite --port 5199`, then `bun strict.ts`. */
import { chromium } from "@playwright/test";

const browser = await chromium.launch();
for (const name of ["tiptap", "blocknote"]) {
  const context = await browser.newContext();
  await context.route(/^https:\/\/www\.youtube/, (r) => r.abort());
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message.slice(0, 160)));
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && !m.text().includes("ERR_FAILED") && problems.push(m.text().slice(0, 160)));
  await page.goto(`http://localhost:5199/${name}.html?strict`, { waitUntil: "networkidle" });
  // The development server bundles on first visit and may reload once; let it settle.
  await page.waitForTimeout(5000);
  await page.reload({ waitUntil: "networkidle" });
  await page.locator(".ed").click();
  for (const [q, text] of [["head", "Title"], ["call", "Note"]]) {
    await page.keyboard.type(`/${q}`);
    await page.getByRole("option").first().waitFor();
    await page.keyboard.press("Enter");
    await page.keyboard.type(text!);
    await page.keyboard.press("Enter");
  }
  await page.waitForTimeout(600);
  const stored = await page.evaluate((k) => localStorage.getItem(k) ?? "", `trial:${name}`);
  console.log(name, "StrictMode: editors", await page.locator("[contenteditable=true]").count(), "heading", stored.includes('"heading"'), "callout", stored.includes('"callout"'), "problems", [...new Set(problems)]);
  await context.close();
}
await browser.close();
