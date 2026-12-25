/** Pictures of every page of the prototype, in every state, at the three widths in light and dark, with the soundness
    check and the page's own errors. They go to shots/new/<state>-<width>-<mode>.jpg, the names index.html shows next
    to today's pictures. `bun docs/prototype/tools/shoot-app.ts [state …] [--width wide] [--mode light]` */
import { close, docs, open, shoot, soundness, widths, type Mode, type Width } from "./lib";

type Who = "Rina" | "Admin Sari" | "Budi" | null;
/** [name, page, who is signed in, something to do first in the page (as text of a function body)] */
const states: [string, string, Who, string?][] = [
  ["catalog", "catalog.html", null],
  ["catalog-search", "catalog.html?q=commit", null],
  ["catalog-topic", "catalog.html?topic=Backend", null],
  ["catalog-nothing", "catalog.html?topic=Mobile", null],
  ["catalog-member", "catalog.html?author=Rina", null],
  ["catalog-signed-in", "catalog.html", "Rina"],
  ["course", "course.html?c=39", null],
  ["course-long", "course.html?c=21", null],
  ["course-arabic", "course.html?c=9001", null],
  ["course-japanese", "course.html?c=23", null],
  ["course-no-description", "course.html?c=22", null],
  ["course-no-lessons", "course.html?c=26", null],
  ["course-missing", "course.html?c=99999", null],
  ["lesson", "lesson.html?c=39&l=91", null],
  ["lesson-last", "lesson.html?c=39&l=94", null],
  ["lesson-of-100", "lesson.html?c=21&l=281", null],
  ["lesson-arabic", "lesson.html?c=9001&l=101", null],
  ["sign-in", "sign-in.html", null],
  ["sign-in-panel", "catalog.html#sign-in", null],
  ["my-courses", "my-courses.html", "Rina"],
  ["my-courses-empty", "my-courses.html", "Budi"],
  ["write-new", "write.html", "Rina"],
  ["write-course", "write.html?c=4002", "Rina"],
  ["write-course-published", "write.html?c=3", "Rina"],
  ["write-course-taken-off", "write.html?c=4004", "Rina"],
  ["write-course-refused", "write.html?c=3", "Budi"],
  ["cover", "cover.html?c=4002", "Rina"],
  ["write-lesson", "write-lesson.html?c=4002&l=40021", "Rina"],
  ["write-lesson-empty", "write-lesson.html?c=4002&l=40022", "Rina"],
  ["admin", "admin.html", "Admin Sari"],
  ["admin-refused", "admin.html", "Rina"],
  ["not-found", "not-found.html", null],
  ["error", "not-found.html?kind=error", null],
  ["refused", "not-found.html?kind=refused", null],
  ["privacy", "privacy.html", null],
];

const args = process.argv.slice(2);
const flag = (name: string) => { const at = args.indexOf(`--${name}`); return at < 0 ? undefined : args.splice(at, 2)[1]; };
const onlyWidth = flag("width") as Width | undefined;
const onlyMode = flag("mode") as Mode | undefined;
const chosen = args.length ? states.filter(([name]) => args.includes(name)) : states;

let wrong = 0;
let taken = 0;
for (const width of (onlyWidth ? [onlyWidth] : Object.keys(widths)) as Width[]) {
  for (const mode of (onlyMode ? [onlyMode] : ["light", "dark"]) as Mode[]) {
    for (const [name, file, who] of chosen) {
      const context = await open(width, mode);
      await context.addInitScript(([mode, who]) => {
        localStorage.setItem("proto-mode", mode as string);
        if (who) localStorage.setItem("proto-app", JSON.stringify({ me: { name: who, admin: who === "Admin Sari" } }));
      }, [mode, who]);
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
      page.on("response", (response) => response.status() >= 400 && errors.push(`${response.status()} ${response.url().split("/").pop()}`));
      await page.goto(`${docs}/prototype/app/${file}`, { waitUntil: "networkidle" });
      // Pictures load when they come near: walk down the page once.
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 50)); } scrollTo(0, 0); });
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(250);
      const got = await soundness(page);
      await shoot(page, `new/${name}-${width}-${mode}.jpg`);
      taken += 1;
      const landed = page.url().split("/").pop();
      const faults = [got.tooWide > 0 && `too wide ${got.tooWide}px`, got.low.length && `low contrast ${got.low.length}: ${got.low.slice(0, 3).join(" | ")}`, got.cut.length && `cut ${got.cut.length}: ${got.cut.slice(0, 3).join(" | ")}`, got.small.length && `small ${got.small.length}: ${got.small.slice(0, 3).join(" | ")}`, errors.length && `errors: ${errors.slice(0, 3).join(" | ")}`, landed !== file && `landed on ${landed}`].filter(Boolean);
      if (faults.length) { wrong += 1; console.log(`WRONG ${name} ${width} ${mode}: ${faults.join("; ")}`); }
      await context.close();
    }
  }
}
await close();
console.log(`${taken} pictures; ${wrong === 0 ? "all sound" : `${wrong} with a fault`}`);
