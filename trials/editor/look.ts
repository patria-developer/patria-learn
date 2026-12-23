/** Writes a small lesson by keyboard in both editors and takes pictures, menu open included. */
import { chromium, devices } from "@playwright/test";

const base = "http://127.0.0.1:4180/trials/editor";
const browser = await chromium.launch();
for (const name of ["tiptap", "blocknote"]) {
  for (const [label, colorScheme, width] of [["light", "light", 900], ["dark", "dark", 900], ["phone", "light", 390]] as const) {
    const page = await browser.newPage({ colorScheme, viewport: { width, height: 1000 } });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && errors.push(m.text()));
    await page.goto(`${base}/${name}.html`);
    const k = page.keyboard;
    const pick = async (q: string) => {
      console.log(name, label, "pick", q);
      await k.type(`/${q}`);
      await page.getByRole("option").first().waitFor({ timeout: 4000 }).catch(async () => { await page.screenshot({ path: "shots/fail.png", fullPage: true }); console.log(await page.evaluate(() => document.querySelector(".ed")!.innerHTML)); process.exit(1); });
      await k.press("Enter");
    };
    const address = async (v: string) => {
      await page.getByRole("dialog").locator("input").fill(v);
      await k.press("Enter");
    };
    await page.locator(".ed").click();
    await pick("head"); await k.type("Make your first page"); await k.press("Enter");
    await k.type("A page is a file the browser can read."); await k.press("Enter");
    await pick("call"); await k.type("Save the file before you refresh."); await k.press("Enter");
    await pick("code"); await k.type("<h1>Hello</h1>"); await k.press("Enter"); await k.press("Enter"); await k.press("Enter");
    if (name === "blocknote") await k.press("Shift+Enter");
    await pick("image"); await address(`http://127.0.0.1:4180/trials/editor/sample.svg`);
    await pick("you"); await address("https://youtu.be/dQw4w9WgXcQ");
    await k.type("/");
    await page.getByRole("option").first().waitFor({ timeout: 4000 }).catch(async () => { await page.screenshot({ path: "shots/fail.png", fullPage: true }); console.log(await page.evaluate(() => document.querySelector(".ed")!.innerHTML)); process.exit(1); });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `shots/${name}-${label}-menu.png`, fullPage: true });
    await k.press("Escape");
    await k.press("Backspace");
    await page.waitForTimeout(600);
    console.log(name, label, (await page.locator(".json").innerText()).replace(/\s+/g, " ").match(/"type": "\w+"/g)?.join(",").replaceAll('"type": ', ""), errors);
    if (label === "light") {
      await page.goto(`${base}/${name}-reader.html`);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `shots/${name}-reader.png`, fullPage: true });
    }
    await page.close();
  }
}
await browser.close();
