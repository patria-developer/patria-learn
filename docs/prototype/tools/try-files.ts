/**
 * Uses the "files in a course" page the way a writer and a reader would and says what happened: adding a file of each
 * kind from the menu, files that can't be added, a stopped and a dropped upload, the room running out for real,
 * renaming, removing, downloading, reading a PDF in the page, and the list of files on a course. Also checks every
 * view at three widths in light and dark, and takes its pictures.
 * `bun docs/prototype/tools/try-files.ts` ends with "all as expected" or a count. Needs `bun docs/prototype/tools/serve.ts`.
 * With WORD_FILES=<folder> it also adds every .docx in that folder, and every .docm under a name that ends in .docx:
 * documents made by real programs, which this repository does not hold.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { close, docs, open, shoot, shots, soundness, widths, type Mode, type Width } from "./lib";

const at = `${docs}/prototype/app/files.html`;
let wrong = 0;
const say = (ok: boolean, what: string) => { if (!ok) wrong++; console.log(`${ok ? "ok  " : "WRONG"} ${what}`); };

const context = await open("desk", "light");
const page = await context.newPage();
const errors: string[] = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("request", (request) => !request.url().startsWith(docs) && !/^(data|blob):/.test(request.url()) && errors.push(`asked the internet for ${request.url()}`));
page.on("response", (response) => response.status() >= 400 && errors.push(`${response.status()} ${response.url()}`));

type Chosen = { name: string; mimeType: string; buffer: Buffer };
const file = (name: string, content: string | Buffer, mimeType = ""): Chosen => ({ name, mimeType, buffer: typeof content === "string" ? Buffer.from(content, "utf8") : content });
const cards = () => page.locator("#text > .file:not(.uploading)");
const count = (n: number) => page.waitForFunction((n) => document.querySelectorAll("#text > .file:not(.uploading)").length === n, n, { timeout: 15_000 }).then(() => true, () => false);
const problem = async () => ((await page.locator("#problem").isVisible()) ? (await page.locator("#problem").textContent())! : "");
/** The problem once it is said: a file is read before it is refused, which takes a moment. */
const told = async () => { await page.locator("#problem").waitFor({ timeout: 5_000 }).catch(() => {}); return problem(); };
const room = async () => (await page.locator("#room span").textContent())!;
const tryOne = (which: string) => page.selectOption("#try", which);
const fromMenu = async (chosen: Chosen) => {
  const chooser = page.waitForEvent("filechooser");
  await page.click("#plus");
  await page.getByRole("menuitem", { name: /^File/ }).click();
  await (await chooser).setFiles(chosen);
};
/** Adds a file that must be refused, and gives the words the writer gets. */
const refused = async (chosen: Chosen) => { const had = await cards().count(); await fromMenu(chosen); const words = await told(); return (await cards().count()) === had && (await page.locator(".uploading").count()) === 0 ? words : `ADDED ${chosen.name}`; };
const texts = {
  allowed: "This kind of file can't be added.",
  pdf: "This file ends in .pdf, but it isn't a PDF.",
  docx: "This file ends in .docx, but it isn't a Word document.",
  macros: "This document holds macros",
  text: "This file can't be read as text.",
};

// ---------------------------------------------------------------- Idea 1, the writer
await page.goto(at, { waitUntil: "networkidle" });
say(page.url().endsWith("#card-write"), `the page opens at ${page.url().split("/").pop()}`);
const opened = await cards().evaluateAll((all) => all.map((each) => `${each.querySelector(".file-kind")!.textContent} ${(each.querySelector("input") as HTMLInputElement).value}`));
say(opened.join(" | ") === "PDF Git cheat sheet | MD Practice tasks", `the lesson opens with: ${opened.join(" | ")}`);
const before = await room();
say(/^Your pictures and files take 41\.2 of 100 MB$/.test(before), `the room line says "${before}"`);

await page.click("#plus");
const offered = await page.locator("#menu button").evaluateAll((all) => all.map((each) => `${each.querySelector("b")!.firstChild!.textContent}${each.getAttribute("aria-disabled") ? " (off)" : ""}`));
say(offered.join(", ") === "Heading (off), Small heading (off), Code (off), Picture (off), YouTube video (off), File, Callout (off)", `the menu offers: ${offered.join(", ")}`);
say((await page.locator("#menu [data-file] small").textContent()) === "A PDF, Word, text or CSV file, up to 20 MB", `File says "${await page.locator("#menu [data-file] small").textContent()}"`);
await page.keyboard.press("Escape");
say(await page.locator("#menu").isHidden(), "Escape closes the menu");

// Files that can't be added. Each is chosen in the file window, so the page reads real bytes.
const zip = Buffer.from("PK\x03\x04\x14\x00 holiday.jpg notes.txt", "latin1");
for (const [chosen, expected, what] of [
  [file("git-slides.pptx", zip), texts.allowed, "a slide show"],
  [file("old-report.doc", Buffer.from("\xd0\xcf\x11\xe0 an old Word file", "latin1")), texts.allowed, "an old .doc"],
  [file("budget.xlsx", zip), texts.allowed, "a spreadsheet"],
  [file("setup.exe", "MZ"), texts.allowed, "a program"],
  [file("notes.md.exe", "# Notes"), texts.allowed, "a program whose name holds .md"],
  [file("page.html", "<script>alert(1)</script>"), texts.allowed, "a web page"],
  [file("no-ending", "plain words"), texts.allowed, "a file without an ending"],
  [file("looks-like.pdf", Buffer.from("\x89PNG\r\n\x1a\n and more", "latin1")), texts.pdf, "a picture named .pdf"],
  [file("late.pdf", "junk %PDF-1.4 later in the file"), texts.pdf, "a file with %PDF- further in"],
  [file("page.pdf", "<html><script>alert(1)</script></html>"), texts.pdf, "a web page named .pdf"],
  [file("notes.docx", zip), texts.docx, "a zip named .docx"],
  [file("essay.docx", "word/document.xml is only written here"), texts.docx, "words named .docx"],
  [file("report.docx", Buffer.from("PK\x03\x04 word/document.xml word/vbaProject.bin", "latin1")), texts.macros, "a .docx that holds a macro part"],
  [file("utf16.txt", Buffer.from("\ufeffHello", "utf16le")), texts.text, "a .txt in UTF-16"],
  [file("latin.csv", Buffer.from("name,city\nJos\xe9,M\xe1laga\n", "latin1")), texts.text, "a .csv in Windows-1252"],
  [file("picture.md", Buffer.from("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR", "latin1")), texts.text, "a picture named .md"],
  [file("zero.txt", "before\0after"), texts.text, "text with a zero byte"],
] as [Chosen, string, string][]) {
  const got = await refused(chosen);
  say(got.startsWith(expected), `${what} (${chosen.name}) is refused: "${got.slice(0, 64)}${got.length > 64 ? "…" : ""}"`);
}
await fromMenu(file("nothing.pdf", ""));
say((await told()) === "This file is empty. Choose another one.", `an empty file: "${await problem()}"`);
// The same from the bar, where the page makes the files itself.
for (const [which, expected] of [["not-allowed", texts.allowed], ["not-docx", texts.docx], ["macros", texts.macros], ["not-text", texts.text]]) {
  await tryOne(which!);
  say((await told()).startsWith(expected!) && (await cards().count()) === 2, `"Try what goes wrong", ${which}: refused`);
}
await tryOne("too-big");
say(/^This file is 23\.4 MB, and the most is 20 MB\./.test(await told()) && (await cards().count()) === 2, `over the limit: "${await problem()}"`);
await tryOne("no-space");
say((await told()).startsWith("There isn't enough room for this file: you can keep 100 MB") && (await page.locator(".uploading").count()) === 0, `no room: "${await problem()}"`);

// The connection drops at 60 %: the row goes and the writer is told.
await tryOne("offline");
await page.locator(".uploading").waitFor();
say((await problem()) === "", "a new try clears the last problem");
await page.locator(".uploading").waitFor({ state: "detached" });
say((await problem()).startsWith("The file didn't reach the site.") && (await cards().count()) === 2 && (await room()) === before, `the connection drops: "${await problem()}", and the room is as before`);

// A slow upload shows how far it is, and can be stopped.
await tryOne("slow");
await page.locator(".uploading").waitFor();
await page.waitForFunction(() => (document.querySelector(".uploading progress") as HTMLProgressElement).value > 20);
const far = (await page.locator(".uploading small").textContent())!;
say(/^\d+(\.\d)? MB of 15 MB$/.test(far), `while it goes up the row says "${far}"`);
await shoot(page, "files/uploading-desk-light.jpg", false);
await page.locator(".uploading [data-stop]").click();
await page.locator(".uploading").waitFor({ state: "detached" });
say((await problem()) === "Adding the file was stopped." && (await cards().count()) === 2, `stopped: "${await problem()}"`);

// A real PDF, made by the browser's own "print to PDF", with the cursor in the first paragraph: it lands under it.
const printed = await context.newPage();
await printed.setContent("<h1>My notes</h1><p>Three things to remember.</p>");
const real = await printed.pdf();
await printed.close();
await page.locator("#text > p").first().click();
await fromMenu(file("my_notes-2.PDF", real, "application/pdf"));
say(await count(3), "a PDF whose name ends in .PDF is added");
const order = await page.locator("#text > *").evaluateAll((all) => all.slice(0, 3).map((each) => (each.matches(".file") ? `file ${(each.querySelector("input") as HTMLInputElement).value}` : each.tagName)));
say(order.join(" | ") === "P | file my notes 2 | P", `the start of the lesson is now: ${order.join(" | ")}`);
say(await page.evaluate(() => document.activeElement?.matches(".file input") ?? false), "the name field of the new file has the focus");
await page.keyboard.type("Notes for chapter 1");
say((await problem()) === "", "no problem is shown after a file that fits");

// Text of each kind, in several scripts and with a byte order mark.
await page.locator("#text > p").last().click();
const added: [Chosen, string][] = [
  [file("reading list.txt", "Baca ini dulu: “Pro Git”, bab 1–3.\nاقرأ هذا أولاً\n日本語のメモ 📝\n"), "TXT reading list"],
  [file("Setup_Notes.md", "\ufeff# Setup\n\n- [x] install\n- [ ] `git config`\n"), "MD Setup Notes"],
  [file("grades.csv", "name,score\n=1+1,\"a, b\"\nRina,90\n"), "CSV grades"],
];
for (const [chosen, expected] of added) {
  const had = await cards().count();
  await fromMenu(chosen);
  const fits = await count(had + 1);
  const last = fits ? await cards().last().evaluate((each) => `${each.querySelector(".file-kind")!.textContent} ${(each.querySelector("input") as HTMLInputElement).value}`) : await problem();
  say(fits && last === expected, `${chosen.name} is added as: ${last}`);
  await page.locator("#text > p").last().click();
}

// Word documents made by real programs, when a folder of them is given.
const folder = process.env.WORD_FILES;
if (folder && existsSync(folder)) {
  for (const name of readdirSync(folder).filter((each) => /\.docx$/i.test(each))) {
    const had = await cards().count();
    await fromMenu(file(name, readFileSync(join(folder, name))));
    const fits = await count(had + 1);
    say(fits && (await cards().last().locator(".file-kind").textContent()) === "DOC", `${name}, a real Word document of ${readFileSync(join(folder, name)).length} bytes, is added${fits ? "" : `: ${await problem()}`}`);
    if (fits) await cards().last().getByRole("button", { name: "Remove the file" }).click();
    await page.locator("#text > p").last().click();
  }
  for (const name of readdirSync(folder).filter((each) => /\.docm$/i.test(each))) {
    const asDocx = await refused(file(name.replace(/\.docm$/i, ".docx"), readFileSync(join(folder, name))));
    say(asDocx.startsWith(texts.macros), `${name}, a real document with macros, under a name that ends in .docx: "${asDocx.slice(0, 40)}…"`);
    const asItIs = await refused(file(name, readFileSync(join(folder, name))));
    say(asItIs.startsWith(texts.allowed), `${name} under its own name: "${asItIs.slice(0, 40)}…"`);
  }
} else console.log("     no WORD_FILES folder given: Word documents made by real programs were not tried");

// Writing goes on under a file.
await page.locator("#text > p").last().click();
await page.keyboard.type("Written after the last block.");
await page.click('[data-side="read"]');

// ---------------------------------------------------------------- Idea 1, the reader
say(page.url().endsWith("#card-read"), "the Reader button leads to #card-read");
const names = await page.locator("#body > .file").evaluateAll((all) => all.map((each) => `${each.querySelector(".file-kind")!.textContent} ${each.querySelector("b")!.textContent} (${each.querySelector("small")!.textContent!.replace(/, [\d.]+ [KM]B$/, "")})`));
say(names.join(" | ") === "PDF Notes for chapter 1 (PDF) | PDF Git cheat sheet (PDF) | MD Practice tasks (Markdown) | TXT reading list (Text) | MD Setup Notes (Markdown) | CSV grades (CSV table)", `readers get: ${names.join(" | ")}`);
say((await page.locator("#body > p").last().textContent()) === "Written after the last block.", "and the line written under the last block");
say((await page.locator("#body [contenteditable], #body input").count()) === 0, "nothing in the lesson can be edited by a reader");
say((await page.locator("[data-open]").count()) === 0, "idea 1 has no Read here button");
const fetch = async (name: string) => {
  const download = page.waitForEvent("download");
  await page.locator("#body > .file", { hasText: name }).getByRole("link", { name: "Download" }).click();
  const got = await download;
  const saved = join(shots, "files", `downloaded-${got.suggestedFilename()}`);
  await got.saveAs(saved);
  return { name: got.suggestedFilename(), saved };
};
const sheet = await fetch("Git cheat sheet");
say(sheet.name === "git-cheat-sheet.pdf", `Download gives ${sheet.name}`);
// pdftotext complains on its error output about a PDF it has to repair, and ends each page with a form feed.
const words = spawnSync("pdftotext", [sheet.saved, "-"], { encoding: "utf8" });
const pages = words.stdout.split("\f").length - 1;
say(words.status === 0 && !words.stderr.trim() && pages === 2, `pdftotext reads the PDF made in the page without a complaint: ${pages} pages${words.stderr.trim() ? `, but says ${words.stderr.trim()}` : ""}`);
say(words.stdout.includes("Git cheat sheet") && words.stdout.includes("git commit -m \"What changed\""), "pdftotext finds its title and a command in it");
for (const [chosen] of added) {
  const got = await fetch(chosen.name.replace(/\.\w+$/, "").replace(/[_-]+/g, " "));
  say(got.name === chosen.name && readFileSync(got.saved).equals(chosen.buffer), `${got.name} comes back byte for byte`);
}

// ---------------------------------------------------------------- Back to the writer: remove with the keyboard
await page.click('[data-side="write"]');
say((await cards().count()) === 6 && (await cards().first().locator("input").inputValue()) === "Notes for chapter 1", "back at the writer the lesson is as it was left");
await cards().first().focus();
await page.keyboard.press("Backspace");
say((await cards().count()) === 5 && (await page.locator("#said").textContent()) === "The file is removed.", "Backspace on a file removes it");
while (await cards().count()) await cards().first().getByRole("button", { name: "Remove the file" }).click();
say((await cards().count()) === 0, "the button removes the others");

// The room runs out for real: 41.2 MB of pictures and 15 MB files.
for (let n = 1; n <= 3; n++) {
  await tryOne("slow");
  await count(n);
}
say((await room()) === "Your pictures and files take 86.2 of 100 MB", `after three files of 15 MB: "${await room()}"`);
await tryOne("slow");
say((await told()).startsWith("There isn't enough room for this file") && (await page.locator(".uploading").count()) === 0, "the fourth is refused: it would not fit");

// ---------------------------------------------------------------- Idea 2, the reader: read a PDF in the page
await page.reload({ waitUntil: "networkidle" });
await page.click('[data-idea="open"]');
await page.click('[data-side="read"]');
const openIt = page.getByRole("button", { name: "Read here" });
say((await openIt.count()) === 1 && (await page.locator("#body > .file").count()) === 2 && (await page.locator(".file-view").isHidden()), "idea 2 shows Read here on the PDF only, and it is closed at first");
await openIt.click();
const shown = await page.locator(".file-view").evaluate((view) => (view.querySelector("iframe") ? `a frame with ${view.querySelector("iframe")!.getAttribute("src")!.replace(/^blob:[^#]*#/, "blob …#")}` : view.textContent));
say(await page.locator(".file-view").isVisible(), `Read here opens: ${shown} (this browser says pdfViewerEnabled is ${await page.evaluate(() => navigator.pdfViewerEnabled)})`);
say((await page.getByRole("button", { name: "Close" }).getAttribute("aria-expanded")) === "true", "the button now says Close");
await page.getByRole("button", { name: "Close" }).click();
say(await page.locator(".file-view").isHidden(), "Close hides it again");

// ---------------------------------------------------------------- Idea 3: files on the course
await page.click('[data-idea="course"]');
await page.click('[data-side="write"]');
const rows = () => page.locator("#list > li.file:not(.uploading)");
say((await rows().count()) === 3 && (await page.locator("#count").textContent()) === "3 files", "the course opens with three files");
const chooser = page.waitForEvent("filechooser");
await page.click("#add");
await (await chooser).setFiles(file("Reading list.pdf", real, "application/pdf"));
await page.waitForFunction(() => document.querySelectorAll("#list > li.file:not(.uploading)").length === 4);
say((await page.locator("#count").textContent()) === "4 files" && (await rows().last().locator("input").inputValue()) === "Reading list", "Add a file adds a fourth, named Reading list");
await tryOne("not-allowed");
say((await told()).startsWith(texts.allowed), "a kind that can't be added is refused here too");
await rows().first().getByRole("button", { name: "Remove the file" }).click();
await page.click('[data-side="read"]');
const listed = await page.locator("#list > li.file").evaluateAll((all) => all.map((each) => `${each.querySelector(".file-kind")!.textContent} ${each.querySelector("b")!.textContent}`));
say(listed.join(" | ") === "MD Practice tasks | CSV Commands | PDF Reading list", `the course page lists: ${listed.join(" | ")}`);
say(((await page.locator(".facts").textContent()) ?? "").endsWith("3 files"), `the facts line says "${await page.locator(".facts").textContent()}"`);
await page.click('[data-side="write"]');
while (await rows().count()) await rows().first().getByRole("button", { name: "Remove the file" }).click();
say((await page.locator("#count").textContent()) === "Readers get no files with this course yet.", "with no files left the writer is told readers get none");
await page.click('[data-side="read"]');
say((await page.locator("#files-title").count()) === 0, "and the course page has no Files part");
say(errors.length === 0, `no errors and nothing asked from the internet${errors.length ? `: ${errors.join(" | ")}` : ""}`);
await context.close();

// ---------------------------------------------------------------- Every view, at three widths, in light and dark
for (const mode of ["light", "dark"] as Mode[]) {
  for (const width of Object.keys(widths) as Width[]) {
    const context = await open(width, mode);
    await context.addInitScript((mode) => localStorage.setItem("proto-mode", mode), mode);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const view of ["card-write", "card-read", "open-read", "course-write", "course-read"]) {
      await page.goto(`${at}#${view}`, { waitUntil: "networkidle" });
      await page.reload({ waitUntil: "networkidle" });
      if (view === "open-read") await page.getByRole("button", { name: "Read here" }).click();
      const sound = await soundness(page);
      await shoot(page, `files/${view}-${width}-${mode}.jpg`);
      const fine = sound.tooWide <= 0 && !sound.low.length && !sound.cut.length && !sound.small.length && !errors.length;
      say(fine, `${view} ${width} ${mode}: too wide ${sound.tooWide}px; low contrast ${sound.low.length} ${sound.low.slice(0, 4).join(", ")}; cut ${sound.cut.length} ${sound.cut.slice(0, 3).join(", ")}; small ${sound.small.length} ${sound.small.slice(0, 4).join(", ")}; errors ${errors.length} ${errors.slice(0, 2).join(" | ")}`);
    }
    await context.close();
  }
}
await close();
console.log(wrong ? `${wrong} not as expected` : "all as expected");
process.exit(wrong ? 1 : 0);
