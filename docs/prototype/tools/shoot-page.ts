/** Pictures of one docs page at the three widths, with the soundness check. `bun docs/prototype/tools/shoot-page.ts audit.html [dark]` */
import { close, docs, open, shoot, soundness, widths, type Mode, type Width } from "./lib";
const [file = "audit.html", mode = "light"] = process.argv.slice(2);
for (const width of Object.keys(widths) as Width[]) {
  const context = await open(width, mode as Mode);
  await context.addInitScript((mode) => localStorage.setItem("proto-mode", mode), mode);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("requestfailed", (request) => errors.push(`failed ${request.url()}`));
  page.on("response", (response) => response.status() >= 400 && errors.push(`${response.status()} ${response.url()}`));
  await page.goto(`${docs}/prototype/${file}`, { waitUntil: "load" });
  // Pictures load when they come near: walk down the page once.
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); });
  await page.waitForLoadState("networkidle");
  const name = file.replace(/\W+/g, "-");
  await shoot(page, `own/${name}-${width}-${mode}.jpg`);
  const got = await soundness(page);
  const broken = await page.evaluate(() => [...document.images].filter((img) => !img.naturalWidth).map((img) => img.getAttribute("src")));
  console.log(`${file} ${width} ${mode}: too wide ${got.tooWide}px; low contrast ${got.low.length} ${got.low.slice(0, 5).join(", ")}; cut ${got.cut.length} ${got.cut.slice(0, 3).join(", ")}; broken pictures ${broken.length} ${broken.join(", ")}; errors ${errors.length} ${errors.slice(0, 3).join(" | ")}; height ${await page.evaluate(() => document.body.scrollHeight)}`);
  await context.close();
}
await close();
