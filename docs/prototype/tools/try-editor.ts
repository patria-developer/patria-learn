/**
 * Uses the lesson editor (app/write-lesson.html) the way an author would and says what happened: a title and text typed
 * with the keyboard, every toolbar button, every block of the "/" menu, a picture, a file that is no picture, a wrong
 * video link, what is saved, a reload, a save that fails, undo and redo, a paste of styled text, deleting with the
 * keyboard, the next lesson, a new lesson, someone who is not the author, a lesson that is not there, a published
 * course, a course of 100 lessons and one in Arabic. Then the page at three widths in light and dark, with pictures.
 * `bun docs/prototype/tools/try-editor.ts` ends with "all as expected" or a count.
 */
import { join } from "node:path";
import type { BrowserContext, Page } from "@playwright/test";
import { close, docs, here, open, shoot, soundness, widths, type Mode, type Width } from "./lib";

const app = `${docs}/prototype/app`;
const at = (c: number, l: number) => `${app}/write-lesson.html?c=${c}&l=${l}`;
let wrong = 0;
let steps = 0;
const say = (ok: boolean, what: string) => { steps++; if (!ok) wrong++; console.log(`${ok ? "ok  " : "WRONG"} ${what}`); };
const errors: string[] = [];
const watch = (page: Page) => {
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => !request.url().startsWith(docs) && !/^(data|blob):/.test(request.url()) && errors.push(`asked the internet for ${request.url()}`));
};
/** Signs in inside the prototype: once per window, so "Start over" and signing out still work after it. */
const signIn = (context: BrowserContext, name: string, kept?: string) =>
  context.addInitScript(([name, kept]) => {
    if (sessionStorage.getItem("try")) return;
    sessionStorage.setItem("try", "1");
    const held = JSON.parse(kept || localStorage.getItem("proto-app") || "{}");
    held.me = name ? { name, admin: false } : null;
    localStorage.setItem("proto-app", JSON.stringify(held));
  }, [name, kept ?? ""]);
const dark = (context: BrowserContext, mode: Mode) => context.addInitScript((mode) => localStorage.setItem("proto-mode", mode), mode);

// What the page tells: the saved text, the blocks on the page, where the focus is.
const savedHtml = (page: Page, c: number, l: number) => page.evaluate(([c, l]) => { const held = JSON.parse(localStorage.getItem("proto-app") ?? "{}"); const course = held.working?.[c] ?? held.courses?.[c]; return course?.chapters.flatMap((chapter: any) => chapter.lessons).find((lesson: any) => lesson.id === l)?.html as string | undefined; }, [c, l]);
const onPage = (page: Page) => page.evaluate(() => (window as any).lessonEditor.serialize() as string);
const tags = (page: Page) => page.evaluate(() => [...document.querySelector("#text")!.children].map((el) => el.tagName.toLowerCase() + (el.className && el.tagName !== "P" ? `.${el.className}` : "")).join(" "));
const focus = (page: Page) => page.evaluate(() => { const el = document.activeElement!; return el.id || el.getAttribute("aria-label") || el.tagName.toLowerCase(); });
const lineOf = (page: Page) => page.locator("#saving").innerText();
const isSaved = (page: Page) => page.waitForFunction(() => document.querySelector("#saving")!.textContent === "Saved", null, { timeout: 8000 });
const pressed = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).getAttribute("aria-pressed");
const key = (page: Page, ...keys: string[]) => keys.reduce((before, each) => before.then(() => page.keyboard.press(each)), Promise.resolve());
const times = (keyName: string, n: number) => Array.from({ length: n }, () => keyName);
const sound = async (page: Page, what: string) => {
  const got = await soundness(page);
  const bad = [got.tooWide > 0 && `${got.tooWide}px too wide`, got.low.length && `low contrast: ${got.low.slice(0, 5).join(", ")}`, got.cut.length && `cut letters: ${got.cut.slice(0, 4).join(", ")}`, got.small.length && `small targets: ${got.small.slice(0, 5).join(", ")}`].filter(Boolean);
  say(bad.length === 0, `${what}: ${bad.length ? bad.join("; ") : "sound"} (sizes ${got.sizes.join(" ")})`);
};

// ---------- An author writes a lesson, at 1280 px ----------
const context = await open("desk", "light");
await signIn(context, "Rina");
const page = await context.newPage();
watch(page);
const type = (words: string) => page.keyboard.type(words);

await page.goto(at(4002, 40022), { waitUntil: "networkidle" });
const first = await page.evaluate(() => ({
  where: document.querySelector("#where")!.textContent,
  crumbs: document.querySelector("#crumbs")!.textContent,
  title: (document.querySelector("#title") as HTMLTextAreaElement).value,
  hint: getComputedStyle(document.querySelector("#text")!, "::before").content,
  lessons: [...document.querySelectorAll("#outline li a")].map((a) => `${a.getAttribute("aria-current") ? "*" : ""}${(a as HTMLElement).innerText.replace(/\s+/g, " ")}`),
  next: [...document.querySelectorAll("#end .primary")].filter((el) => el.checkVisibility()).map((el) => el.textContent!.trim()),
  box: getComputedStyle(document.querySelector("#text")!).borderTopWidth,
  bottom: document.querySelector("#text")!.getBoundingClientRect().bottom,
  window: innerHeight,
}));
say(first.where === "Lesson 2 of 2, Transitions" && first.crumbs === "My courses/Animation with CSS/Easing", `the draft's empty lesson opens: “${first.where}”, crumbs “${first.crumbs}”`);
say(first.title === "Easing" && (await focus(page)) === "text", `the title field holds “${first.title}” and the cursor is in the ${await focus(page)}`);
say(/Write the lesson\. Type \/ for a heading, code, a picture, a video or a callout\./.test(first.hint), `the empty text shows one grey line: ${first.hint}`);
say(first.box === "0px" && first.bottom >= first.window - 8, `the writing area has no box and reaches the bottom of the window (${Math.round(first.bottom)} of ${first.window} px)`);
say(first.lessons.join(" | ") === "1 Your first transition | *2 Easing Empty" && first.next.join() === "Add the next lesson", `the outline marks this lesson (${first.lessons.join(" | ")}) and the next step is “${first.next.join()}”`);

// The title, typed.
await page.click("#title");
await key(page, "Control+a");
await type("Easing curves");
const named = await page.evaluate(() => ({ crumbs: document.querySelector("#crumbs [aria-current]")!.textContent, outline: document.querySelector("#outline a[aria-current] .name")!.textContent, tab: document.title }));
say(named.crumbs === "Easing curves" && named.outline === "Easing curves" && named.tab.startsWith("Easing curves"), `typing the title changes the crumbs, the outline and the tab (“${named.tab}”)`);
await key(page, "Enter");
say((await focus(page)) === "text", "Enter in the title goes to the text");

// Text, typed.
await type("A");
say((await page.evaluate(() => getComputedStyle(document.querySelector("#text")!, "::before").content)) === "none", "the grey line is gone at the first key");
await type("n easing curve says how fast a change goes at each moment of its time.");
const lastKey = Date.now();
say((await lineOf(page)) === "Saving…", "from the first key the line says “Saving…”");
await isSaved(page);
const took = Date.now() - lastKey;
say(took > 1300 && took < 3000, `it saves by itself: “Saved” ${(took / 1000).toFixed(1)} s after the last key`);
say((await savedHtml(page, 4002, 40022)) === "<p>An easing curve says how fast a change goes at each moment of its time.</p>", `then “Saved”, and the stand-in server holds ${await savedHtml(page, 4002, 40022)}`);

// The "/" menu.
await key(page, "Enter");
await type("/");
const menu = await page.evaluate(() => { const menu = document.querySelector("#menu") as HTMLElement; const line = [...document.querySelector("#text")!.children].at(-1)!.getBoundingClientRect(); const box = menu.getBoundingClientRect(); return { open: !menu.hidden, items: [...menu.querySelectorAll("button b")].map((b) => b.textContent), under: Math.round(box.top - line.bottom), left: Math.round(box.left - line.left), on: menu.querySelector(".on b")?.textContent, said: document.querySelector("#text")!.getAttribute("aria-activedescendant") }; });
say(menu.open && menu.items.join(", ") === "Heading, Small heading, Code, Picture, YouTube video, Callout", `“/” on an empty line opens the menu: ${menu.items.join(", ")}`);
say(menu.under >= 0 && menu.under < 16 && menu.left >= 0 && menu.left < 24, `the menu is at the cursor (${menu.under} px under the line, ${menu.left} px from its start) and “${menu.on}” is marked (${menu.said})`);
await shoot(page, "app/write-lesson-menu-desk-light.jpg", false);
await type("hea");
say((await page.locator("#menu button b").allInnerTexts()).join(", ") === "Heading, Small heading", `typing “hea” filters: ${(await page.locator("#menu button b").allInnerTexts()).join(", ")}`);
await type("x");
say((await page.locator("#menu").innerText()) === "No block is called “heax”.", `typing on: “${await page.locator("#menu").innerText()}”`);
await key(page, "Backspace");
await key(page, "Escape");
say((await page.locator("#menu").isHidden()) && (await onPage(page)).endsWith("<p>/hea</p>") && (await focus(page)) === "text", "Escape closes the menu, leaves what was typed and the cursor in the text");
await key(page, ...times("Backspace", 4));
await type("/");
await key(page, "ArrowDown", "ArrowDown", "ArrowUp", "ArrowUp");
await key(page, "Enter");
await type("Built-in curves");
say((await tags(page)) === "p h2" && (await onPage(page)).endsWith("<h2>Built-in curves</h2>"), `arrows and Enter choose Heading: ${await tags(page)}`);
await key(page, "Enter");
await type("/small");
await key(page, "Enter");
await type("Linear");
await key(page, "Enter");
say((await tags(page)) === "p h2 h3 p", `“/small” and Enter give a small heading, Enter after it a new line: ${await tags(page)}`);
await type("- ease");
await key(page, "Enter");
await type("ease-in-out");
await key(page, "Enter", "Enter");
await type("1. Pick a curve");
await key(page, "Enter");
await type("Try it");
await key(page, "Enter", "Enter");
say((await tags(page)) === "p h2 h3 ul ol p" && (await onPage(page)).endsWith("<ul><li>ease</li><li>ease-in-out</li></ul><ol><li>Pick a curve</li><li>Try it</li></ol>"), `“- ” and “1. ” start lists, Enter on an empty item leaves them: ${await tags(page)}`);
await type("/code");
await key(page, "Enter");
await type(".box { transition: transform 0.3s ease-out; }");
await key(page, "Enter");
await type(".box:hover { transform: scale(1.1); }");
const code = await page.evaluate(() => ({ blocks: document.querySelectorAll("#text pre").length, lines: document.querySelector("#text pre code")!.textContent!.trimEnd().split("\n").length }));
say(code.blocks === 1 && code.lines === 2, `Code: Enter makes a new line inside the block (${code.lines} lines in ${code.blocks} block)`);
await key(page, "Control+Enter");
await type("/callout");
say((await tags(page)) === "p h2 h3 ul ol pre p", `Ctrl+Enter leaves the code block: ${await tags(page)}`);
await key(page, "Enter");
await type("Try each curve.");
await key(page, "Enter");
await type("Then pick one.");
await key(page, "Enter", "Enter");
say((await tags(page)) === "p h2 h3 ul ol pre aside.callout p" && (await onPage(page)).endsWith('<aside class="callout">Try each curve.<br>Then pick one.</aside>'), `Callout: Enter breaks the line, Enter on its empty last line leaves it: ${(await onPage(page)).slice(-66)}`);

// A YouTube video: a wrong link, then a right one.
await type("/video");
await key(page, "Enter");
say((await focus(page)) === "ask-value" && (await page.locator("#ask-label").innerText()) === "YouTube link", "YouTube video asks for the link in a field under the toolbar");
await type("https://vimeo.com/12345");
await key(page, "Enter");
say((await page.locator("#problem").innerText()).startsWith("That is not a YouTube link.") && (await page.locator("#text .video").count()) === 0, `a Vimeo link is refused: “${await page.locator("#problem").innerText()}”`);
await page.fill("#ask-value", "youtu.be/dQw4w9WgXcQ?t=42");
await key(page, "Enter");
const video = await page.evaluate(() => { const el = document.querySelector("#text .video") as HTMLElement | null; return { href: el?.dataset.href, words: el?.innerText.replace(/\s+/g, " "), frames: document.querySelectorAll("iframe").length }; });
say((await onPage(page)).endsWith('<div class="video" data-href="https://www.youtube.com/watch?v=dQw4w9WgXcQ">youtube.com/watch?v=dQw4w9WgXcQ</div>'), "it is saved as div.video with the address in data-href and as its words");
say(video.href === "https://www.youtube.com/watch?v=dQw4w9WgXcQ" && video.frames === 0 && (await page.locator("#ask").isHidden()) && (await focus(page)) === "text", `a youtu.be link becomes a drawn box (“${video.words}”), nothing is loaded from YouTube, the cursor is under it`);

// A picture: through the menu, then a file that is no picture and one that is too large.
await type("/pic");
// The script starts listening for the file chooser before the key that opens it, with one question to the page in between.
const opening = page.waitForEvent("filechooser");
const offered = await page.evaluate(() => ({ open: !document.querySelector("#menu")!.hasAttribute("hidden"), items: [...document.querySelectorAll("#menu button b")].map((b) => b.textContent).join(), focus: document.activeElement?.id, last: [...document.querySelector("#text")!.children].slice(-3).map((el) => `${el.tagName}:${el.textContent!.slice(0, 20)}`).join(" | ") }));
say(offered.open && offered.items === "Picture", `“/pic” leaves Picture in the menu (${JSON.stringify(offered)})`);
await key(page, "Enter");
const chooser = await opening;
await chooser.setFiles(join(here, "data/photos/keys.jpg"));
await page.waitForSelector('#text figure img[src^="data:image/jpeg"]');
const picture = await page.evaluate(() => { const img = document.querySelector("#text figure img") as HTMLImageElement; return { wide: img.naturalWidth, tall: img.naturalHeight, focus: document.activeElement?.closest("label")?.textContent, text: document.querySelector("#text")!.textContent!.includes("/pic") }; });
say(picture.wide === 1000 && picture.tall === 1600 && !picture.text && /^What the picture shows/.test(picture.focus ?? ""), `Picture opens the file chooser; keys.jpg stands in the text (${picture.wide} by ${picture.tall}) and the cursor is in “${picture.focus}”`);
await type("Hands on a laptop keyboard");
await page.click("#text figcaption");
await type("The keys you will use most");
await key(page, "Enter");
say((await onPage(page)).includes('alt="Hands on a laptop keyboard"><figcaption>The keys you will use most</figcaption></figure>') && (await focus(page)) === "text", "the words for people who can't see it and the caption are on the picture; Enter in the caption goes on under it");
await type("That is all about easing.");
await page.setInputFiles("#file", join(here, "data/photos.js"));
say((await page.locator("#problem").innerText()) === "That file is not a picture." && (await page.locator("#text figure").count()) === 1, `a script file is refused: “${await page.locator("#problem").innerText()}”`);
await page.setInputFiles("#file", { name: "huge.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(10_000_001) });
say(/over 10 MB/.test(await page.locator("#problem").innerText()) && (await page.locator("#text figure").count()) === 1, `a picture of 10,000,001 bytes is refused: “${await page.locator("#problem").innerText()}”`);
// A picture of 2400 px, dropped on the text.
await page.evaluate(async () => {
  const canvas = document.createElement("canvas");
  canvas.width = 2400;
  canvas.height = 600;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#24b9fd";
  pen.fillRect(0, 0, 2400, 600);
  pen.fillStyle = "#4254a6";
  pen.fillRect(200, 100, 900, 400);
  const blob: Blob = await new Promise((done) => canvas.toBlob((made) => done(made!), "image/png"));
  const carried = new DataTransfer();
  carried.items.add(new File([blob], "wide.png", { type: "image/png" }));
  document.querySelector("#text h2")!.scrollIntoView({ block: "center" });
  const onto = document.querySelector("#text h2")!.getBoundingClientRect();
  document.querySelector("#text")!.dispatchEvent(new DragEvent("drop", { dataTransfer: carried, bubbles: true, cancelable: true, clientX: onto.left + 20, clientY: onto.top + 10 }));
});
await page.waitForFunction(() => document.querySelectorAll("#text figure").length === 2 && [...document.querySelectorAll("#text figure img")].every((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth));
const dropped = await page.evaluate(() => { const img = document.querySelector("#text h2 + figure img") as HTMLImageElement | null; return { wide: img?.naturalWidth, after: img?.closest("figure")!.previousElementSibling!.tagName, problem: document.querySelector("#problem")!.textContent }; });
say(dropped.wide === 1600 && dropped.after === "H2" && dropped.problem === "", `a 2400 px picture dropped on the heading stands under it, made ${dropped.wide} px wide`);
await page.locator("#text figure .ed-pic input").first().fill("Two blocks of color");

// The toolbar, on the first paragraph.
const inFirst = async (skip: number, take: number) => { await page.click("#text > p:first-child", { position: { x: 4, y: 12 } }); await key(page, "Home", ...times("ArrowRight", skip), ...times("Shift+ArrowRight", take)); };
await inFirst(3, 6);
await page.getByRole("button", { name: "Bold", exact: true }).click();
say((await pressed(page, "Bold")) === "true" && (await pressed(page, "Italic")) === "false", "Bold on the selected word; the button shows as pressed");
await inFirst(10, 5);
await page.getByRole("button", { name: "Italic", exact: true }).click();
await inFirst(16, 4);
await page.getByRole("button", { name: "Code", exact: true }).click();
say((await pressed(page, "Italic")) === "false" && (await pressed(page, "Code")) === "true", "Italic and Code on two more words; Code shows as pressed");
await inFirst(21, 3);
await page.getByRole("button", { name: "Link", exact: true }).click();
say((await focus(page)) === "ask-value" && (await page.locator("#ask-label").innerText()) === "Link address", "Link asks for the address in the field under the toolbar");
await type("javascript:alert(1)");
await key(page, "Enter");
say((await page.locator("#problem").innerText()).startsWith("That is not an address a link can go to.") && (await page.locator("#text a").count()) === 0, `an address that runs code is refused: “${await page.locator("#problem").innerText()}”`);
await page.fill("#ask-value", "example.com/easing");
await key(page, "Enter");
const firstLine = (await onPage(page)).split("</p>")[0];
say(firstLine === '<p>An <strong>easing</strong> <em>curve</em> <code>says</code> <a href="https://example.com/easing">how</a> fast a change goes at each moment of its time.', `the first paragraph is now ${firstLine}</p>`);
await inFirst(5, 0);
const inBold = [await pressed(page, "Bold"), await pressed(page, "Italic"), await pressed(page, "Code"), await pressed(page, "Link")].join();
await inFirst(22, 0);
const inLink = [await pressed(page, "Bold"), await pressed(page, "Italic"), await pressed(page, "Code"), await pressed(page, "Link")].join();
say(inBold === "true,false,false,false" && inLink === "false,false,false,true", `with the cursor in the bold word Bold is pressed, in the link Link is (${inBold} / ${inLink})`);
await page.getByRole("button", { name: "Link", exact: true }).click();
say((await page.inputValue("#ask-value")) === "https://example.com/easing" && (await page.locator("#ask-other").innerText()) === "Remove the link", "Link on a link shows its address, to change or remove");
await page.click("#ask-other");
say(!(await onPage(page)).includes("<a "), "“Remove the link” leaves the word");
await key(page, "Control+z");
say((await onPage(page)).split("</p>")[0] === firstLine, "Ctrl+Z brings the link back");

// Typing, undo and redo, with keys and with the buttons.
await key(page, "Control+End");
await page.waitForTimeout(1600);
await type(" More.");
const typed = await onPage(page);
await key(page, "Control+z");
const undone = await onPage(page);
await key(page, "Control+y");
const redone = await onPage(page);
say(typed.endsWith("easing. More.</p>") && undone.endsWith("easing.</p>") && redone === typed, "Ctrl+Z takes the last words away, Ctrl+Y brings them back");
await page.getByRole("button", { name: "Undo", exact: true }).click();
const byButton = await onPage(page);
const canRedo = await page.getByRole("button", { name: "Redo", exact: true }).getAttribute("aria-disabled");
await page.getByRole("button", { name: "Redo", exact: true }).click();
say(byButton === undone && canRedo === "false" && (await onPage(page)) === typed && (await page.getByRole("button", { name: "Redo", exact: true }).getAttribute("aria-disabled")) === "true" && (await focus(page)) === "text", "the Undo and Redo buttons do the same, and Redo greys out when there is nothing to redo");
await key(page, "Control+z");

// "+": the same menu, from the toolbar.
await key(page, "Control+End");
await page.getByRole("button", { name: "Add a block", exact: true }).click();
say((await page.locator("#menu").isVisible()) && (await focus(page)) === "block-h2" && (await page.getByRole("button", { name: "Add a block", exact: true }).getAttribute("aria-expanded")) === "true", "“+” opens the block menu with the focus on its first block");
await key(page, "Escape");
say((await page.locator("#menu").isHidden()) && (await focus(page)) === "text", "Escape closes it and the cursor is back in the text");
await page.getByRole("button", { name: "Add a block", exact: true }).click();
await key(page, ...times("ArrowDown", 5), "Enter");
say((await onPage(page)).endsWith('<aside class="callout">That is all about easing.</aside>') && (await focus(page)) === "text", "“+”, arrows to Callout and Enter turn the line into a callout");
await key(page, "Control+z");
say((await onPage(page)).endsWith("<p>That is all about easing.</p>"), "Ctrl+Z turns it back into a paragraph");

// Paste of styled text.
await key(page, "Control+End", "Enter");
await page.evaluate(() => {
  const carried = new DataTransfer();
  carried.setData("text/html", '<meta charset="utf-8"><div style="font-family: Comic Sans MS; background: yellow"><h1 style="color: red; font-size: 40px">Pasted title</h1><p class="MsoNormal" style="margin: 0"><span style="font-size: 30px; font-weight: 700">Heavy</span> and <font color="red" face="Arial">red</font> and <b style="font-weight: normal">not bold</b> and <i>slanted</i> with <a href="javascript:alert(1)" onclick="alert(2)">a bad link</a> and <a href="https://example.com/ok" style="color: green" target="_blank">a good one</a>.</p><script>alert(3)</script><style>p { color: red }</style><table><tr><td>A cell</td></tr></table><img src="https://example.com/track.png" alt="tracker"><iframe src="https://www.youtube.com/embed/x"></iframe><h4>Deep heading</h4><blockquote>Quoted</blockquote></div>');
  carried.setData("text/plain", "Pasted title Heavy and red");
  document.querySelector("#text")!.dispatchEvent(new ClipboardEvent("paste", { clipboardData: carried, bubbles: true, cancelable: true }));
});
const pasted = (await onPage(page)).split("<p>That is all about easing.</p>")[1];
say(pasted.length < 500 && pasted === '<h2>Pasted title</h2><p><strong>Heavy</strong> and red and not bold and <em>slanted</em> with a bad link and <a href="https://example.com/ok">a good one</a>.</p><p>A cell</p><h3>Deep heading</h3><p>Quoted</p>', `pasted styled text keeps only the lesson's tags: ${pasted.slice(0, 400)}`);
const junk = await page.evaluate(() => document.querySelectorAll("#text [style], #text span:not([data-ui]), #text font, #text table, #text script, #text iframe, #text [onclick], #text [class]:not(.callout):not(.video):not([data-ui]):not([data-ui] *)").length);
say(junk === 0, `nothing of the styles, fonts, table, script or frame is in the page (${junk} such things)`);

// What is saved.
await isSaved(page);
const saved = (await savedHtml(page, 4002, 40022))!;
const check = await page.evaluate((html) => {
  const allowed: Record<string, string[]> = { P: [], H2: [], H3: [], UL: [], OL: [], LI: [], PRE: [], CODE: [], ASIDE: ["class"], A: ["href"], STRONG: [], EM: [], BR: [], FIGURE: [], IMG: ["src", "alt"], FIGCAPTION: [], DIV: ["class", "data-href"] };
  const bad: string[] = [];
  const seen: Record<string, number> = {};
  for (const el of new DOMParser().parseFromString(html, "text/html").body.querySelectorAll("*")) {
    const tag = el.tagName;
    seen[tag.toLowerCase()] = (seen[tag.toLowerCase()] ?? 0) + 1;
    if (!allowed[tag]) bad.push(tag);
    else for (const each of el.attributes) if (!allowed[tag]!.includes(each.name)) bad.push(`${tag}[${each.name}]`);
    if (tag === "ASIDE" && el.className !== "callout") bad.push("aside without callout");
    if (tag === "DIV" && (el.className !== "video" || !/^https:\/\/www\.youtube\.com\/watch\?v=/.test(el.getAttribute("data-href") ?? ""))) bad.push("div that is no video");
    if (tag === "IMG" && !/^data:image\/jpeg;base64,/.test(el.getAttribute("src") ?? "")) bad.push("img from elsewhere");
  }
  return { bad, seen, kb: Math.round(html.length / 1024), odd: /\u200b|&nbsp;|\u00a0/.test(html) };
}, saved);
const every = ["p", "h2", "h3", "ul", "ol", "li", "pre", "code", "aside", "a", "strong", "em", "br", "figure", "img", "figcaption", "div"];
say(check.bad.length === 0 && !check.odd && every.every((tag) => check.seen[tag]), `the saved HTML (${check.kb} KB) holds only the allowed tags and every one of them: ${JSON.stringify(check.seen)}${check.bad.length ? ` BAD ${check.bad.join(", ")}` : ""}`);
say(saved === (await onPage(page)) && /<pre><code>\.box \{ transition: transform 0\.3s ease-out; \}\n\.box:hover \{ transform: scale\(1\.1\); \}<\/code><\/pre>/.test(saved), "the code block is saved with its two lines, and what is saved is what is on the page");
await shoot(page, "app/write-lesson-written-desk-light.jpg", true);

// Reload.
await page.reload({ waitUntil: "networkidle" });
const again = await page.evaluate(() => ({ title: (document.querySelector("#title") as HTMLTextAreaElement).value, same: (window as any).lessonEditor.serialize(), empty: document.querySelector("#text")!.classList.contains("is-empty"), mark: (document.querySelector("#outline a[aria-current] small") as HTMLElement).hidden }));
say(again.title === "Easing curves" && again.same === saved && !again.empty && again.mark, "after a reload the title and every block are still there, and the outline no longer calls the lesson empty");
const written = await page.evaluate(() => localStorage.getItem("proto-app")!);

// The toolbar and the next step stay in view.
await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(100);
const stuck = await page.evaluate(() => { const tools = document.querySelector("#tools")!.getBoundingClientRect(); const end = document.querySelector("#end")!.getBoundingClientRect(); const out = document.querySelector("#outline")!.getBoundingClientRect(); return { scrolled: scrollY, tools: Math.round(tools.top), end: end.top >= 0 && end.bottom <= innerHeight, outline: out.top >= 0 && out.top < 100 }; });
say(stuck.scrolled > 300 && stuck.tools === 0 && stuck.end && stuck.outline, `scrolled ${stuck.scrolled} px down, the toolbar is at the top of the window, the outline and the next step are still in view`);

// A save that fails.
await page.click("#fail");
say((await page.locator("#fail").innerText()) === "The next save will fail", "the footer's “Make the next save fail” is on");
await page.click("#text > p:last-of-type");
await key(page, "Control+End");
await type(" One more thing.");
await page.waitForFunction(() => document.querySelector("#saving")!.classList.contains("bad"), null, { timeout: 5000 });
const failed = { line: await lineOf(page), kept: (await onPage(page)).includes("One more thing."), stored: ((await savedHtml(page, 4002, 40022)) ?? "").includes("One more thing.") };
say(/^Not saved\. Your words are still here\.\s*Try again$/.test(failed.line) && failed.kept && !failed.stored, `the save fails: “${failed.line.replace(/\s+/g, " ")}”; the words are on the page and not yet on the server`);
await shoot(page, "app/write-lesson-not-saved-desk-light.jpg", false);
await page.click("#saving button");
say((await lineOf(page)) === "Saving…", "“Try again” says “Saving…”");
await isSaved(page);
say(((await savedHtml(page, 4002, 40022)) ?? "").includes("One more thing."), "then “Saved”, and the server has the words");

// Everything can be deleted with the keyboard.
await page.click("#text figure + p", { position: { x: 4, y: 10 } });
await key(page, "Home", "Backspace");
say((await focus(page)).startsWith("Picture"), "Backspace at the start of the line under a picture steps onto the picture");
await key(page, "Backspace");
say((await page.locator("#text figure").count()) === 1 && (await focus(page)) === "text", "Backspace again removes it and the cursor is back in the text");
await page.click("#text .video", { position: { x: 30, y: 30 } });
say((await focus(page)).startsWith("YouTube video"), "a press on the video selects it");
await key(page, "Delete");
say((await page.locator("#text .video").count()) === 0 && (await focus(page)) === "text", "Delete removes the selected video");
await page.locator("#text figure [data-remove]").click();
say((await page.locator("#text figure").count()) === 0, "“Remove the picture” removes the other one");
await page.click("#text h2");
await key(page, "Home", "Backspace");
say((await tags(page)).startsWith("p p h3"), `Backspace at the start of a heading makes it a paragraph: ${await tags(page)}`);
await page.click("#text pre");
await key(page, "Control+Home");
await key(page, "Control+a", "Backspace");
const cleared = await page.evaluate(() => ({ tags: [...document.querySelector("#text")!.children].map((el) => el.tagName).join(), empty: document.querySelector("#text")!.classList.contains("is-empty"), html: (window as any).lessonEditor.serialize() }));
say(cleared.tags === "P" && cleared.empty && cleared.html === "", "Ctrl+A and Backspace delete everything: one empty line and the grey hint again");
await key(page, "Control+z");
say((await onPage(page)).includes("<pre><code>.box"), "Ctrl+Z brings the lesson back");
// Put the lesson back as it was written, for the rest of the try-out.
await page.evaluate((written) => localStorage.setItem("proto-app", written), written);
await page.goto(`${app}/catalog.html`, { waitUntil: "networkidle" });
await page.evaluate((written) => localStorage.setItem("proto-app", written), written);

// The next lesson, and leaving before the save.
await page.goto(at(4002, 40021), { waitUntil: "networkidle" });
say((await page.locator("#next").innerText()).trim() === "Next lesson" && (await page.locator("#next-add").isHidden()) && (await focus(page)) === "text", "the first lesson's next step is “Next lesson”");
await key(page, "Control+End");
await type(" Try it.");
await page.click("#next");
await page.waitForURL(/l=40022/);
await page.waitForLoadState("networkidle");
say(((await savedHtml(page, 4002, 40021)) ?? "").includes("fades in. Try it.</p>") && (await page.inputValue("#title")) === "Easing curves", "“Next lesson” pressed right after typing saves first, then opens the next lesson");

// "Add the next lesson".
await page.click("#next-add");
say((await focus(page)) === "next-title" && (await page.locator("#next-add").isHidden()), "“Add the next lesson” asks for its title in a field in its place");
await key(page, "Enter");
say((await page.locator("#next-problem").innerText()) === "Give the lesson a title.", `without a title: “${await page.locator("#next-problem").innerText()}”`);
await type("Keyframes");
await page.click("#next-yes");
say((await page.locator("#next-yes").innerText()) .replace("…", "") === "Adding" && (await page.locator("#next-yes").isDisabled()), "while it is added the button says “Adding…” and can't be pressed twice");
await page.waitForURL((url) => !/l=40022/.test(url.search));
await page.waitForLoadState("networkidle");
const added = await page.evaluate(() => ({ where: document.querySelector("#where")!.textContent, title: (document.querySelector("#title") as HTMLTextAreaElement).value, focus: document.activeElement!.id, hint: document.querySelector("#text")!.classList.contains("is-empty"), lessons: document.querySelectorAll("#outline li a").length, see: (document.querySelector("#see") as HTMLElement).hidden, why: document.querySelector("#see-empty")!.textContent }));
say(added.where === "Lesson 3 of 3, Transitions" && added.title === "Keyframes" && added.focus === "text" && added.hint && added.lessons === 3, `the new lesson opens: “${added.where}”, titled “${added.title}”, cursor in the text, the grey hint showing`);
say(added.see && added.why === "Readers don't get an empty lesson.", `in place of “See what readers see”: “${added.why}”`);
await sound(page, "an empty lesson, desk light");
await shoot(page, "app/write-lesson-empty-desk-light.jpg", false);

// More keys, on the new lesson.
await type("First line");
await key(page, "Enter", "Control+b");
const boldOn = await pressed(page, "Bold");
await type("heavy");
await key(page, "Control+b");
await type(" then ");
await key(page, "Control+e");
await type("code");
await key(page, "Control+e");
await type(" then ");
await key(page, "Control+i");
await type("slanted");
await key(page, "Control+i");
await type(" end");
say(boldOn === "true" && (await onPage(page)).endsWith("<p><strong>heavy</strong> then <code>code</code> then <em>slanted</em> end</p>"), `Ctrl+B, Ctrl+E and Ctrl+I with nothing selected work on what is typed next: ${(await onPage(page)).slice(-78)}`);
await key(page, "Enter");
await type("/code");
await key(page, "Enter");
await type("line one");
await key(page, "ArrowDown");
await type("after the code");
say((await tags(page)) === "p p pre p" && (await onPage(page)).endsWith("<pre><code>line one</code></pre><p>after the code</p>"), `the down arrow at the end of a last code block gives a line under it: ${await tags(page)}`);
await key(page, "Enter");
await type("/callout");
await key(page, "Enter", "Backspace");
say((await tags(page)) === "p p pre p p", "Backspace in an empty callout makes it a plain line again");
await type("/");
await key(page, "Enter");
await type("Part two");
await key(page, "Enter");
await type("body");
await key(page, "Home", "Backspace");
say((await onPage(page)).endsWith("<h2>Part twobody</h2>"), "Backspace at the start of the line under a heading joins it to the heading");
await key(page, "Control+z");
say((await onPage(page)).endsWith("<h2>Part two</h2><p>body</p>"), "and Ctrl+Z parts them again");
await key(page, "Control+End", "Enter");
const paste = (html: string, plain: string) => page.evaluate(([html, plain]) => { const carried = new DataTransfer(); if (html) carried.setData("text/html", html); carried.setData("text/plain", plain!); (document.activeElement!.closest("#text") ?? document.querySelector("#text"))!.dispatchEvent(new ClipboardEvent("paste", { clipboardData: carried, bubbles: true, cancelable: true })); }, [html, plain]);
await paste("", "one\ntwo\n\nthree <b>not a tag</b>");
say((await onPage(page)).endsWith("<p>body</p><p>one<br>two</p><p>three &lt;b&gt;not a tag&lt;/b&gt;</p>"), `plain text pasted as lines and paragraphs: ${(await onPage(page)).slice(-62)}`);
await page.click("#text pre");
await key(page, "Control+End");
await page.click("#text pre");
await paste('<p style="color: red">styled <b>words</b></p>', "\n  indented();");
say((await onPage(page)).includes("<pre><code>line one\n  indented();</code></pre>"), "a paste into a code block is plain text with its spaces");
await page.click("#text h2");
await key(page, "End");
await paste('<h1>Big</h1><ul><li>one</li></ul><p style="font-size: 40px">and <i>more</i></p>', "Big one and more");
say((await onPage(page)).includes("<h2>Part twoBig<br>one<br>and <em>more</em></h2>"), `a paste into a heading brings words only, no blocks: ${/<h2>.*?<\/h2>/.exec(await onPage(page))?.[0]}`);
await key(page, "Control+z");
await page.click("#text > p:first-child");
await key(page, "Home", "ArrowRight", "ArrowRight", "Shift+ArrowDown", "Shift+ArrowDown", "Shift+ArrowDown");
await type("X");
const across = await page.evaluate(() => ({ junk: document.querySelectorAll("#text [style], #text span, #text font, #text div:not(.video)").length, loose: [...document.querySelector("#text")!.childNodes].filter((node) => node.nodeType === 3 && node.nodeValue!.trim()).length, html: (window as any).lessonEditor.serialize() as string }));
say(across.junk === 0 && across.loose === 0 && across.html.startsWith("<p>FiX"), `typing over a selection that runs through three blocks leaves clean blocks: ${across.html.slice(0, 60)}…`);
await key(page, "Control+z");
await key(page, "Tab");
say(!(await page.evaluate(() => document.querySelector("#text")!.contains(document.activeElement))), `Tab is not caught by the text: the focus goes on to “${await focus(page)}”`);
// The browser's own storage is full (pictures are kept in it here): the words stay, and the page says why.
await page.click("#text > p:first-child");
const filled = await page.evaluate(() => { let size = 4_000_000; let n = 0; while (size > 500) { try { localStorage.setItem(`fill-${n}`, "x".repeat(size)); n++; } catch { size = Math.floor(size / 2); } } return n; });
await type("Still here. ");
await page.waitForFunction(() => document.querySelector("#saving")!.classList.contains("bad"), null, { timeout: 5000 });
say(filled > 0 && /no room left/.test(await page.locator("#problem").innerText()) && (await onPage(page)).includes("Still here."), `with the browser's storage full the save is not called done: “${await page.locator("#problem").innerText()}”`);
await page.evaluate(() => { for (const name of Object.keys(localStorage)) if (name.startsWith("fill-")) localStorage.removeItem(name); });
await page.click("#saving button");
await isSaved(page);
say(((await savedHtml(page, 4002, Number(new URL(page.url()).searchParams.get("l")))) ?? "").includes("Still here."), "with room again, “Try again” saves the words");

// "Add a lesson" in the outline: created without a title, so the title comes first.
const keyframes = new URL(page.url()).searchParams.get("l");
await page.click("#outline [data-add]");
await page.waitForURL((url) => url.searchParams.get("l") !== keyframes);
await page.waitForLoadState("networkidle");
await page.waitForFunction(() => document.querySelectorAll("#outline li a").length === 4, null, { timeout: 5000 });
const untitled = await page.evaluate(() => ({ where: document.querySelector("#where")!.textContent, focus: document.activeElement!.id, crumb: document.querySelector("#crumbs [aria-current]")!.textContent, name: document.querySelector("#outline a[aria-current] .name")!.textContent, help: (document.querySelector("#title-problem") as HTMLElement).hidden }));
say(untitled.where === "Lesson 4 of 4, Transitions" && untitled.focus === "title" && untitled.crumb === "Untitled lesson" && untitled.name === "Untitled lesson" && untitled.help, `“Add a lesson” in the outline opens a new lesson with the cursor in its empty title (“${untitled.where}”, shown as “${untitled.name}”)`);
await key(page, "Tab");
say(!(await page.locator("#title-problem").isHidden()), `leaving the title empty says: “${await page.locator("#title-problem").innerText()}”`);

// Someone who is not the author, nobody, a lesson and a course that are not there.
await page.evaluate(() => (window as any).store.signIn("Budi"));
await page.goto(at(4002, 40022), { waitUntil: "networkidle" });
const other = await page.evaluate(() => ({ said: document.querySelector("#refused")!.textContent, ways: [...document.querySelectorAll("#refused a")].map((a) => `${a.textContent}→${a.getAttribute("href")}`), editor: (document.querySelector("#grid") as HTMLElement).hidden, leak: document.body.textContent!.includes("Animation with CSS") }));
say(other.editor && !other.leak && /^There is no course of yours here/.test(other.said ?? "") && other.ways.join() === "Go to my courses→my-courses.html,Go to the catalog→catalog.html", `another member on Rina's draft: “${other.said}” (${other.ways.join(", ")}), and the draft's name is not shown`);
await sound(page, "refused, desk light");
await page.goto(at(3, 1), { waitUntil: "networkidle" });
const reader = await page.evaluate(() => ({ said: document.querySelector("#refused")!.textContent, ways: [...document.querySelectorAll("#refused a")].map((a) => `${a.textContent}→${a.getAttribute("href")}`) }));
say(/^Only its author can write this course/.test(reader.said ?? "") && reader.ways[0] === "Read the course→course.html?c=3", `another member on Rina's published course: “${reader.said}” (${reader.ways.join(", ")})`);
await shoot(page, "app/write-lesson-refused-desk-light.jpg", false);
await page.evaluate(() => (window as any).store.signOut());
await page.goto(at(4002, 40022), { waitUntil: "commit" });
await page.waitForURL(/sign-in\.html/);
say(new URL(page.url()).searchParams.get("next") === "write-lesson.html?c=4002&l=40022", `signed out, the page sends to ${page.url().split("/").pop()}`);
await page.goto(`${app}/catalog.html`, { waitUntil: "networkidle" });
await page.evaluate(() => (window as any).store.signIn("Rina"));
await page.goto(at(4002, 999999), { waitUntil: "networkidle" });
const lost = await page.evaluate(() => ({ said: document.querySelector("#refused")!.textContent, ways: [...document.querySelectorAll("#refused a")].map((a) => `${a.textContent}→${a.getAttribute("href")}`) }));
say(/^This lesson is not in the course/.test(lost.said ?? "") && lost.ways[0] === "Back to the course→write.html?c=4002", `a lesson that is not there: “${lost.said}” (${lost.ways.join(", ")})`);
await page.goto(at(777, 1), { waitUntil: "networkidle" });
say(/^There is no course of yours here/.test((await page.locator("#refused").innerText()) ?? ""), "a course that is not there says the same as someone else's draft");

// Rina's published course: saved, but not what readers get until "Save changes".
await page.goto(at(3, 1), { waitUntil: "networkidle" });
const before = await onPage(page);
say(!(await page.locator("#not-live").isVisible()) && (await page.locator("#outline .state").innerText()) === "Published" && before.length > 200, "a published course without changes says nothing about readers yet");
await key(page, "Control+End");
await type(" Only I see this yet.");
await isSaved(page);
const split = await page.evaluate(() => { const store = (window as any).store; const mine = store.working(3).chapters[0].lessons[0]; const theirs = store.get(3).chapters[0].lessons[0]; return { mine: store.textOf(mine).includes("Only I see this yet."), theirs: store.textOf(theirs).includes("Only I see this yet."), changes: store.hasChanges(3) }; });
say(split.mine && !split.theirs && split.changes, "typing there is saved in the author's copy; readers still get the old text");
say((await page.locator("#not-live").isVisible()) && (await page.locator("#not-live").innerText()) === "Readers don't see this change yet. Press “Save changes” on the course.", `after the change it says near the saving line: “${await page.locator("#not-live").innerText()}”`);
await sound(page, "a published course's lesson, desk light");
await shoot(page, "app/write-lesson-published-desk-light.jpg", false);
await context.close();

// ---------- A hundred lessons, a very long title, and Arabic ----------
const longName = "A member with a rather long name, Raden Mas Haryo Kusumaningrat";
const many = await open("desk", "light");
await signIn(many, longName);
const tab = await many.newPage();
watch(tab);
await tab.goto(`${app}/catalog.html`, { waitUntil: "networkidle" });
const ids = await tab.evaluate(() => (window as any).store.lessonsOf((window as any).store.get(21)).map((lesson: any) => lesson.id) as number[]);
await tab.goto(at(21, ids[69]!), { waitUntil: "networkidle" });
const hundred = await tab.evaluate(() => { const list = document.querySelector("#list")!; const mine = list.querySelector("a[aria-current]")!.getBoundingClientRect(); const box = list.getBoundingClientRect(); return { lessons: list.querySelectorAll("li a").length, where: document.querySelector("#where")!.textContent, inView: mine.top >= box.top && mine.bottom <= box.bottom && mine.bottom <= innerHeight, listScrolled: list.scrollTop, pageScrolled: scrollY, crumbsHigh: document.querySelector("#crumbs")!.getBoundingClientRect().height }; });
say(ids.length === 100 && hundred.lessons === 100 && hundred.inView && hundred.pageScrolled === 0 && hundred.listScrolled > 500, `course 21, lesson 70 of 100: the outline is scrolled ${Math.round(hundred.listScrolled)} px so the lesson is in view, the page itself is not (${hundred.where?.slice(0, 20)}…)`);
say(hundred.crumbsHigh < 40, `the 193-letter course title stays on one line of the crumbs (${Math.round(hundred.crumbsHigh)} px high)`);
await sound(tab, "lesson 70 of 100, desk light");
await shoot(tab, "app/write-lesson-100-desk-light.jpg", false);
await tab.click("#outline [data-add]");
say((await tab.locator("#outline-answer").innerText()) === "This course has 100 lessons, which is the most a course can have.", `“Add a lesson” on a full course: “${await tab.locator("#outline-answer").innerText()}”`);
await tab.goto(at(21, ids[99]!), { waitUntil: "networkidle" });
await tab.click("#next-add");
say((await tab.locator("#next-problem").innerText()) === "This course has 100 lessons, which is the most a course can have." && (await tab.locator("#next-form").isHidden()), "“Add the next lesson” on its last lesson says the same and asks for no title");
await tab.goto(at(21, ids[0]!), { waitUntil: "networkidle" });
const longTitle = await tab.evaluate(() => { const title = document.querySelector("#title") as HTMLTextAreaElement; return { letters: title.value.length, fits: title.scrollHeight <= title.clientHeight + 1, lines: Math.round(title.clientHeight / parseFloat(getComputedStyle(title).lineHeight)), wide: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
say(longTitle.letters === 73 && longTitle.fits && longTitle.lines >= 2 && longTitle.wide === 0, `a title that is one word of ${longTitle.letters} letters breaks over ${longTitle.lines} lines and the page is no wider than the window`);
await sound(tab, "a very long title, desk light");
await many.close();

const arabic = await open("desk", "light");
await signIn(arabic, "محمد");
const rtl = await arabic.newPage();
watch(rtl);
await rtl.goto(at(9001, 101), { waitUntil: "networkidle" });
const right = await rtl.evaluate(() => { const first = document.querySelectorAll("#text p")[1]!; const pre = document.querySelector("#text pre")!; const box = document.querySelector("#text")!.getBoundingClientRect(); const range = document.createRange(); range.selectNodeContents(first); const lines = [...range.getClientRects()]; return { dir: first.getAttribute("dir"), way: getComputedStyle(first).direction, flush: Math.round(first.getBoundingClientRect().right - Math.max(...lines.map((line) => line.right))), pre: getComputedStyle(pre).direction, title: getComputedStyle(document.querySelector("#title")!).direction, all: [...document.querySelectorAll("#text > :not(pre)")].every((el) => el.getAttribute("dir") === "auto") }; });
say(right.dir === "auto" && right.way === "rtl" && right.all && right.pre === "ltr" && right.flush < 3, `the Arabic lesson: every block has dir="auto", its paragraphs run from the right (${right.flush} px from the right edge), code stays left to right`);
await rtl.keyboard.press("Control+End");
await rtl.keyboard.press("Enter");
await rtl.keyboard.type("هذا سطر جديد.");
const typedRtl = await rtl.evaluate(() => { const last = [...document.querySelectorAll("#text > p")].at(-1)!; return { dir: last.getAttribute("dir"), way: getComputedStyle(last).direction, text: last.textContent }; });
say(typedRtl.dir === "auto" && typedRtl.way === "rtl" && typedRtl.text === "هذا سطر جديد.", "a new line typed in Arabic runs from the right too");
await sound(rtl, "the Arabic lesson, desk light");
await shoot(rtl, "app/write-lesson-arabic-desk-light.jpg", false);
await arabic.close();

// ---------- The page at three widths, in light and dark ----------
/** How many letters stand on the full lines of the longest paragraph, and the size of its text. */
const measure = (page: Page) => page.evaluate(() => {
  const longest = [...document.querySelectorAll("#text > p")].sort((a, b) => b.textContent!.length - a.textContent!.length)[0]!;
  const tops = new Map<number, number>();
  const walker = document.createTreeWalker(longest, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    for (let at = 0; at < node.data.length; at++) { range.setStart(node, at); range.setEnd(node, at + 1); const top = Math.round(range.getBoundingClientRect().top); tops.set(top, (tops.get(top) ?? 0) + 1); }
  }
  const lines = [...tops.values()];
  const full = lines.length > 1 ? lines.slice(0, -1) : lines;
  return { size: parseFloat(getComputedStyle(longest).fontSize), letters: Math.round(full.reduce((a, b) => a + b, 0) / full.length), lines: lines.length, column: Math.round(longest.getBoundingClientRect().width) };
});
for (const width of Object.keys(widths) as Width[]) {
  for (const mode of ["light", "dark"] as Mode[]) {
    const window = await open(width, mode);
    await signIn(window, "Rina", written);
    await dark(window, mode);
    const view = await window.newPage();
    watch(view);
    const name = (state: string) => `app/write-lesson-${state}-${width}-${mode}.jpg`;

    // The lesson written above, with every block.
    await view.goto(at(4002, 40022), { waitUntil: "networkidle" });
    await view.waitForTimeout(150);
    await sound(view, `the written lesson, ${width} ${mode}`);
    await shoot(view, name("written"), false);
    if (mode === "light") {
      const laid = await view.evaluate(() => { const rect = (id: string) => document.querySelector(id)!.getBoundingClientRect(); const [outline, text, end, keys] = [rect("#outline"), rect("#text"), rect("#end"), rect("#keys")]; return { outline: outline.width ? Math.round(outline.left) : null, text: Math.round(text.left), textWide: Math.round(text.width), end: Math.round(end.left), endTop: Math.round(end.top), keys: keys.width ? Math.round(keys.left) : null, fold: document.querySelector("#fold")!.checkVisibility(), window: innerWidth, high: innerHeight, endBottom: Math.round(end.bottom) }; });
      if (width === "phone") say(laid.fold && laid.outline === null && laid.keys === null && laid.endBottom === laid.high, `phone: the outline and the keys are behind one button, the next step is a bar at the bottom of the window (${JSON.stringify(laid)})`);
      else say(!laid.fold && laid.outline !== null && laid.outline < laid.text && laid.end > laid.text + 500 && laid.keys === laid.end, `${width}: the outline stands left of the text (${laid.outline} px), the text at ${laid.text} px, the next step and the keys right of it (${laid.end} px of ${laid.window})`);
    }
    if (mode === "light" || width === "wide") await shoot(view, name("written-whole"), true);

    // A long lesson of text: letters on a line, the size of the text.
    await view.goto(at(3, 1), { waitUntil: "networkidle" });
    const lines = await measure(view);
    const wanted = width === "phone" ? lines.size === 17 && lines.letters >= 30 && lines.letters <= 50 : lines.size === (width === "wide" ? 19 : 17) && lines.letters >= 62 && lines.letters <= 78;
    if (mode === "light") say(wanted, `${width}: text of ${lines.size} px, ${lines.letters} letters on a line (a column of ${lines.column} px)`);
    await sound(view, `a published lesson, ${width} ${mode}`);

    // The menu, the field with a problem, the failed save.
    await view.goto(at(4002, 40022), { waitUntil: "networkidle" });
    await view.keyboard.press("Control+End");
    await view.keyboard.press("Enter");
    await view.keyboard.type("/");
    const fits = await view.evaluate(() => { const box = document.querySelector("#menu")!.getBoundingClientRect(); return box.left >= 0 && box.right <= innerWidth && box.height > 100; });
    say(fits, `the “/” menu fits in the window, ${width} ${mode}`);
    await sound(view, `the “/” menu open, ${width} ${mode}`);
    if (mode === "light" || width === "wide") await shoot(view, name("menu"), false);
    await view.keyboard.type("video");
    await view.keyboard.press("Enter");
    await view.keyboard.type("not a link");
    await view.keyboard.press("Enter");
    await sound(view, `the link field with its problem, ${width} ${mode}`);
    if (mode === "light" && width !== "desk") await shoot(view, name("field"), false);
    await view.keyboard.press("Escape");
    await view.evaluate(() => (window as any).store.failNext(true));
    await view.keyboard.type("Words that must not be lost.");
    await view.waitForFunction(() => document.querySelector("#saving")!.classList.contains("bad"), null, { timeout: 5000 });
    await sound(view, `not saved, ${width} ${mode}`);
    if (width === "phone" && mode === "light") {
      await shoot(view, name("not-saved"), false);
      // On a phone: the button that holds the outline and the keys, and the bars that stay.
      await view.click("#saving button");
      await view.waitForFunction(() => document.querySelector("#saving")!.textContent === "Saved");
      await view.evaluate(() => scrollTo(0, 0));
      await view.click("#fold");
      const open = await view.evaluate(() => ({ outline: document.querySelector("#outline")!.checkVisibility(), keys: document.querySelector("#keys")!.checkVisibility(), said: document.querySelector("#fold")!.getAttribute("aria-expanded") }));
      say(open.outline && open.keys && open.said === "true", "phone: the button opens the outline and the list of keys");
      await sound(view, "the outline open, phone light");
      await shoot(view, name("outline"), false);
      await view.click("#fold");
      await view.evaluate(() => scrollTo(0, 900));
      await view.waitForTimeout(100);
      const bars = await view.evaluate(() => ({ tools: Math.round(document.querySelector("#tools")!.getBoundingClientRect().top), end: Math.round(innerHeight - document.querySelector("#end")!.getBoundingClientRect().bottom), y: scrollY }));
      say(bars.y > 500 && bars.tools === 0 && bars.end === 0, `phone, scrolled ${bars.y} px: the toolbar is at the top and the next step at the bottom of the window`);
      await shoot(view, name("scrolled"), false);
      // The footer's own buttons can still be reached above the bar.
      await view.evaluate(() => scrollTo(0, document.body.scrollHeight));
      const reach = await view.evaluate(() => document.querySelector("#fail")!.getBoundingClientRect().bottom <= document.querySelector("#end")!.getBoundingClientRect().top);
      say(reach, "phone: at the end of the page the footer stands above the bar, not under it");
    }

    // An empty lesson and the hundred lessons.
    await view.goto(at(4001, 40011), { waitUntil: "networkidle" });
    await view.keyboard.press("Control+a");
    await view.keyboard.press("Backspace");
    await sound(view, `an empty lesson, ${width} ${mode}`);
    if (mode === "light" || width === "wide") await shoot(view, name("empty"), false);
    await window.close();
  }
}

// ---------- Can a reader read it? ----------
const reading = await open("desk", "light");
await signIn(reading, "Rina", written);
const read = await reading.newPage();
const failedLoads: string[] = [];
read.on("response", (response) => response.status() >= 400 && failedLoads.push(`${response.status()} ${response.url().split("/").pop()}`));
read.on("pageerror", (error) => failedLoads.push(error.message));
await read.goto(`${app}/lesson.html?c=4002&l=40022`, { waitUntil: "networkidle" });
await read.waitForTimeout(300);
await read.evaluate(() => scrollTo(0, document.body.scrollHeight));
await read.waitForTimeout(400);
const seen = await read.evaluate(() => ({ loaded: [...document.querySelectorAll("main figure img")].map((img) => (img as HTMLImageElement).naturalWidth).join(" and "), videoWords: (document.querySelector("main .video") as HTMLElement | null)?.innerText, words: document.querySelector("main")!.textContent!, h2: [...document.querySelectorAll("main h2")].map((el) => el.textContent), pre: document.querySelectorAll("main pre").length, callout: document.querySelectorAll("main .callout").length, figure: document.querySelectorAll("main figure img").length, alt: (document.querySelector("main figure img") as HTMLImageElement | null)?.alt, video: document.querySelectorAll("main .video").length, link: document.querySelector('main a[href="https://example.com/easing"]')?.textContent, frames: document.querySelectorAll("iframe").length }));
if (failedLoads.length || !seen.words.trim()) console.log(`     the reading page is not there yet or did not draw: ${failedLoads.join(", ") || "empty"}`);
say(seen.words.includes("An easing curve says how fast a change goes") && seen.h2.includes("Built-in curves") && seen.pre === 1 && seen.callout === 1 && seen.figure === 2 && seen.video === 1 && seen.link === "how" && seen.frames === 0, `the reading page shows what was written: the text, the heading, ${seen.pre} code block, ${seen.callout} callout, ${seen.figure} pictures (${seen.loaded} px wide, alt “${seen.alt}”), ${seen.video} video box that says “${seen.videoWords}”, the link`);
await shoot(read, "app/write-lesson-as-read-desk-light.jpg", true);
await reading.close();

say(errors.length === 0, `page errors and asks to the internet: ${errors.length}${errors.length ? ` ${[...new Set(errors)].join(" | ")}` : ""}`);
await close();
console.log(wrong ? `${wrong} of ${steps} not as expected` : `all ${steps} as expected`);
