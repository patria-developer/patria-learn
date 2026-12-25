/**
 * Pictures of a direction's pages at 2048, 1280 and 390 px, in light and dark, and a check of each: no wider than
 * the window, enough contrast, no cut letters, no small targets, no errors. Needs `bun run docs`.
 * `bun docs/prototype/tools/shoot-directions.ts a [catalog|lesson]` writes shots/directions/a-catalog-wide-light.jpg …
 */
import { close, docs, open, shoot, soundness, widths, type Mode, type Width } from "./lib";

const [which = "a", only] = process.argv.slice(2);
let problems = 0;
for (const direction of which.split(",")) {
  for (const name of ["catalog", "lesson"].filter((each) => !only || each === only)) {
    for (const width of Object.keys(widths) as Width[]) {
      for (const mode of ["light", "dark"] as Mode[]) {
        const context = await open(width, mode);
        await context.addInitScript((mode) => localStorage.setItem("proto-mode", mode), mode);
        const page = await context.newPage();
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
        page.on("requestfailed", (request) => errors.push(`failed ${request.url()}`));
        page.on("request", (request) => !request.url().startsWith(docs) && !request.url().startsWith("data:") && errors.push(`asked the internet for ${request.url()}`));
        const response = await page.goto(`${docs}/prototype/directions/${direction}/${name}.html`, { waitUntil: "networkidle" });
        await page.waitForTimeout(250);
        await shoot(page, `directions/${direction}-${name}-${width}-${mode}.jpg`);
        await shoot(page, `directions/${direction}-${name}-${width}-${mode}-top.jpg`, false);
        const got = await soundness(page);
        const bad = [response?.status() !== 200 && `status ${response?.status()}`, got.tooWide > 0 && `${got.tooWide}px too wide`, got.low.length && `low contrast: ${got.low.slice(0, 6).join(", ")}`, got.cut.length && `cut letters: ${got.cut.slice(0, 4).join(", ")}`, got.small.length && `small targets: ${got.small.slice(0, 6).join(", ")}`, errors.length && `errors: ${errors.slice(0, 3).join(" | ")}`].filter(Boolean);
        problems += bad.length;
        console.log(`${direction} ${name} ${width} ${mode}: ${bad.length ? bad.join("; ") : "sound"} (${got.sizes.length} text sizes)`);
        await context.close();
      }
    }
  }
}
console.log(problems ? `${problems} problems` : "all sound");
await close();
