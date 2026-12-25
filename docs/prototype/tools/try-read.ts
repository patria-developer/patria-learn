/**
 * Reads the way a person would and says what happened: from the catalog through a filter into a course, two lessons
 * on with Next, Back and Forward, the arrow keys, the copy button, the last lesson and what comes after it; then the
 * extreme courses, addresses that lead nowhere, what an author sees and an admin does not, the phone's outline button, how long
 * the lines of a lesson are, and whether one page moves into the next. Last it checks every state at three widths in
 * light and dark and takes pictures into shots/app/read-….
 * `bun docs/prototype/tools/try-read.ts [walk|sound]` ends with "all as expected" or a count.
 */
import type { Page } from "@playwright/test";
import { close, docs, open, shoot, soundness, widths, type Mode, type Width } from "./lib";

const app = `${docs}/prototype/app`;
const only = process.argv[2];
let wrong = 0;
let steps = 0;
const say = (ok: boolean, what: string) => { steps++; if (!ok) wrong++; console.log(`${ok ? "ok   " : "WRONG"} ${what}`); };

/** Everything that may not happen on a page: an error, a question box, a request to another host. */
function watch(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("dialog", (dialog) => { errors.push(`a box asked: ${dialog.message()}`); void dialog.dismiss(); });
  page.on("request", (request) => !request.url().startsWith(docs) && !/^(data|blob):/.test(request.url()) && errors.push(`asked the internet for ${request.url()}`));
  return errors;
}
const go = (page: Page, address: string) => page.goto(`${app}/${address}`, { waitUntil: "networkidle" });
const text = async (page: Page, selector: string) => ((await page.locator(selector).count()) ? (await page.locator(selector).first().innerText()).replace(/\s+/g, " ").trim() : "(nothing)");
const there = async (page: Page, selector: string) => (await page.locator(selector).count()) > 0 && (await page.locator(selector).first().isVisible());
const last = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("proto-last") ?? "null"));
const lessonIds = (page: Page, course: number) => page.evaluate((course) => { const store = (window as any).store; return store.lessonsOf(store.forReading(course)).map((lesson: any) => lesson.id) as number[]; }, course);
/** What a lesson from the editor may hold: a picture with its words, a video, and two things from other sites that must not load. */
const fromEditor = '<p>A <strong>transition</strong> changes a value over time.</p><figure><img src="../data/photos/grid.jpg" alt="A page laid out as a grid"><figcaption>The page as a grid: each part in its own track.</figcaption></figure><div class="video" data-href="https://www.youtube.com/watch?v=dQw4w9WgXcQ">youtube.com/watch?v=dQw4w9WgXcQ</div><iframe src="https://www.youtube.com/embed/none" title="Keyframes, step by step"></iframe><p><img src="https://example.com/far.jpg" alt="a picture kept on another site"></p><pre><code>.button { transition: background-color 0.2s; }</code></pre>';
const writeAsRina = (page: Page) =>
  page.evaluate((html) => {
    const store = (window as any).store;
    store.signIn("Rina");
    const course = store.working(4002);
    course.chapters[0].lessons[0].html = html;
    store.keep(4002, course);
  }, fromEditor);

if (!only || only === "walk") {
  // ------------------------------------------------------------ The journey of a reader, at 1280 px
  const context = await open("desk", "light");
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: docs });
  const page = await context.newPage();
  const errors = watch(page);

  await go(page, "catalog.html");
  await page.click('#tabs a:has-text("Backend")');
  const backend = await page.locator("#shelves .course").count();
  say(new URL(page.url()).searchParams.get("topic") === "Backend" && backend > 1, `catalog: the Backend filter shows ${backend} courses at ${new URL(page.url()).search}`);
  await page.click('#shelves .course h3 a:text-is("Intro to Git")');
  await page.waitForURL(/course\.html\?c=39$/);
  await page.waitForLoadState("networkidle");
  say((await text(page, "#title")) === "Intro to Git" && (await text(page, "#start")) === "Start reading", `its card opens the course page: “${await text(page, "#title")}”, button “${await text(page, "#start")}”`);
  say((await text(page, "#facts")) === "Backend, Beginner, 5 lessons in 2 chapters" && (await text(page, "#about")).startsWith("Save your work"), `the head says: ${await text(page, "#facts")}`);
  const author = await page.locator(".course-head .member").getAttribute("href");
  say(author === "catalog.html?author=Patria%20Developer", `the author is a link to their courses: ${author}`);
  say((await page.locator(".chapter").count()) === 2 && (await page.locator(".chapter li a").count()) === 5, `the outline has ${await page.locator(".chapter").count()} chapters and ${await page.locator(".chapter li a").count()} lessons, each a link`);
  say((await page.locator(".course-head").evaluate((el) => getComputedStyle(el).viewTransitionName)) === "c-39", "the head carries the name c-39, the same as its card");
  say(!(await there(page, "#change")) && !(await there(page, "#state")), "a reader sees no “Change this course” and no state line");
  say((await page.locator("#content .button.primary").count()) === 1, "one primary button on the course page");

  await page.click("#start");
  await page.waitForURL(/lesson\.html\?c=39&l=90$/);
  await page.waitForLoadState("networkidle");
  say((await text(page, "#title")) === "What Git is" && (await text(page, "#where")) === "Lesson 1 of 5, Getting started", `Start reading opens “${await text(page, "#title")}”: ${await text(page, "#where")}`);
  say((await text(page, '#outline [aria-current="page"]')).endsWith("What Git is") && (await text(page, ".crumbs")) === "Catalog / Intro to Git", `crumbs “${await text(page, ".crumbs")}”, the outline marks “${await text(page, '#outline [aria-current="page"]')}”`);
  say(!(await there(page, "#previous")) && (await text(page, "#next")) === "Next Your first commit", `the first lesson has no Previous; Next says “${await text(page, "#next")}”`);
  say((await text(page, "#parts")).includes("Set up Git") && (await page.locator("#content .button.primary").count()) === 1, `beside the text: “On this page” lists ${await page.locator("#parts a").count()} parts; one primary button`);
  await page.click("#next");
  await page.waitForURL(/l=91$/);
  await page.waitForLoadState("networkidle");
  say((await text(page, "#title")) === "Your first commit" && (await text(page, "#where")).startsWith("Lesson 2 of 5"), `Next: “${await text(page, "#title")}”, ${await text(page, "#where")}`);
  await page.click("#next");
  await page.waitForURL(/l=92$/);
  await page.waitForLoadState("networkidle");
  const third = await last(page);
  say((await text(page, "#title")) === "Undo a mistake" && JSON.stringify(third) === JSON.stringify({ course: 39, lesson: 92, at: 2, of: 5, title: "Undo a mistake" }), `Next again: “${await text(page, "#title")}”; remembered as ${JSON.stringify(third)}`);

  await page.goBack({ waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("#title")?.textContent === "Your first commit");
  say((await last(page)).at === 1 && (await text(page, '#outline [aria-current="page"]')).endsWith("Your first commit"), `Back: “${await text(page, "#title")}”, and that is the lesson remembered (${(await last(page)).at + 1} of 5)`);
  await page.goForward({ waitUntil: "load" });
  await page.waitForFunction(() => document.querySelector("#title")?.textContent === "Undo a mistake");
  say((await last(page)).at === 2, `Forward: “${await text(page, "#title")}”, remembered again`);

  await page.keyboard.press("ArrowRight");
  await page.waitForURL(/l=93$/);
  await page.waitForLoadState("networkidle");
  const byKey = await text(page, "#title");
  await page.keyboard.press("ArrowLeft");
  await page.waitForURL(/l=92$/);
  await page.waitForLoadState("networkidle");
  say(byKey === "Branches" && (await text(page, "#title")) === "Undo a mistake", `the right arrow key goes to “${byKey}”, the left one back to “${await text(page, "#title")}”`);
  await page.focus("#search input");
  await page.keyboard.type("git");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(300);
  say(/l=92$/.test(page.url()), "with the cursor in the search box the arrow keys stay in the box");
  await page.locator("#search input").fill("");
  await page.locator("#title").click();

  const code = await page.locator("#body pre code").first().innerText();
  await page.locator(".copy").first().click();
  await page.waitForFunction(() => document.querySelector(".copy")?.textContent === "Copied");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  say(copied === code && (await text(page, "#said")) === "Copied", `Copy answers “Copied” and the clipboard holds “${copied.split("\n")[0]}”`);
  await page.waitForFunction(() => document.querySelector(".copy")?.textContent === "Copy", undefined, { timeout: 4000 });
  say(true, "two seconds later the button says Copy again");
  // Where a page may not use the clipboard (a plain http address that is not this computer), the old way still copies.
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }));
  await page.locator(".copy").nth(1).click();
  await page.waitForTimeout(150);
  say(["Copied", "Press Ctrl+C"].includes(await text(page, ".copy >> nth=1")), `without the clipboard the button answers “${await text(page, ".copy >> nth=1")}”`);

  await page.click('#outline a:has-text("Pull requests")');
  await page.waitForURL(/l=94$/);
  await page.waitForLoadState("networkidle");
  say((await text(page, "#finished-title")) === "You finished Intro to Git" && !(await there(page, "#next")), `the last lesson, from the outline: “${await text(page, "#finished-title")}”, no Next`);
  say((await page.locator("#to-catalog").getAttribute("href")) === "catalog.html" && (await page.locator("#to-course").getAttribute("href")) === "course.html?c=39" && (await there(page, "#previous")), "after it: the catalog (primary), the course page and Previous");
  const moreCourses = await page.evaluate(() => {
    const store = (window as any).store;
    return [...document.querySelectorAll("#more-list .course h3 a")].map((link) => ({ title: link.textContent, topic: store.published().find((course: any) => `course.html?c=${course.id}` === link.getAttribute("href"))?.topic }));
  });
  say(moreCourses.length >= 2 && moreCourses.length <= 3 && moreCourses.every((each) => each.topic === "Backend"), `and ${moreCourses.length} more Backend courses: ${moreCourses.map((each) => each.title).join(", ")}`);
  say((await page.locator("#content .button.primary").count()) === 1, "one primary button at the end of a course");
  await shoot(page, "app/read-walk-end-desk-light.jpg");
  await page.click("#more-list .course h3 a >> nth=0");
  await page.waitForURL(/course\.html\?c=\d+$/);
  await page.waitForLoadState("networkidle");
  say((await text(page, "#title")) === moreCourses[0]!.title && (await there(page, "#start")), `one of them opens its course page: “${await text(page, "#title")}”`);

  await go(page, "course.html?c=39");
  say((await text(page, "#start")) === "Go on with lesson 5" && (await page.locator("#start").getAttribute("href")) === "lesson.html?c=39&l=94" && (await text(page, ".chapter a.last")).includes("You stopped here"), `back on the course page the button says “${await text(page, "#start")}”, and the outline marks: ${await text(page, ".chapter a.last")}`);
  await shoot(page, "app/read-walk-go-on-desk-light.jpg", false);
  await go(page, "catalog.html");
  say((await text(page, "#front .start")) === "Go on with lesson 5 of 5" && (await page.locator("#front .block").count()) === 0, `the catalog's front table offers: ${await text(page, "#front .start")}`);

  // ------------------------------------------------------------ The extreme courses
  await go(page, "course.html?c=21");
  const longTitle = await text(page, "#title");
  say(longTitle.length === 193 && (await page.locator("#title.long").count()) === 1 && (await page.locator(".chapter li a").count()) === 100, `course 21: a title of ${longTitle.length} letters steps down a size; ${await page.locator(".chapter li a").count()} lessons listed`);
  const columns = await page.evaluate(() => new Set([...document.querySelectorAll(".chapter li")].map((item) => Math.round(item.getBoundingClientRect().left))).size);
  say(columns >= 2, `at 1280 px its 100 lessons stand in ${columns} columns; the outline is ${await page.evaluate(() => Math.round(document.querySelector(".course-outline #chapters")!.getBoundingClientRect().height))} px high`);
  await page.fill("#find", "step 42");
  say((await page.locator(".chapter li:visible").count()) === 1 && (await text(page, "#lessons-count")) === "1 of 100 lessons", `“Find a lesson” with “step 42”: ${await text(page, ".chapter li:visible")} (${await text(page, "#lessons-count")})`);
  await page.fill("#find", "zebra");
  say((await text(page, "#none-found")).startsWith("No lesson has “zebra” in its title."), `with “zebra”: ${await text(page, "#none-found")}`);
  await page.click("#show-all");
  say((await page.locator(".chapter li:visible").count()) === 100 && (await text(page, "#lessons-count")) === "100 lessons in 2 chapters", "“Show all lessons” brings all 100 back");
  const ids21 = await lessonIds(page, 21);
  await go(page, `lesson.html?c=21&l=${ids21[41]}`);
  const inSight = () => page.evaluate(() => { const list = document.querySelector("#outline .outline-list")!.getBoundingClientRect(); const now = document.querySelector('#outline [aria-current="page"]')!.getBoundingClientRect(); return now.top >= list.top && now.bottom <= list.bottom && now.bottom <= innerHeight; });
  say((await text(page, "#where")).startsWith("Lesson 42 of 100") && (await inSight()), `lesson 42 of 100: the outline has scrolled to it (${await text(page, '#outline [aria-current="page"]')})`);
  const before = await page.evaluate(() => document.querySelector("#outline .outline-list")!.scrollTop);
  await page.click("#next");
  await page.waitForURL(new RegExp(`l=${ids21[42]}$`));
  await page.waitForLoadState("networkidle");
  const after = await page.evaluate(() => document.querySelector("#outline .outline-list")!.scrollTop);
  say(before === after && (await inSight()), `on to lesson 43 the outline stays where it was (scrolled ${before} px, then ${after} px)`);
  await page.fill("#outline .find input", "step 99");
  say((await page.locator("#outline li:visible").count()) === 1, `the outline's own “Find a lesson” with “step 99” leaves ${await page.locator("#outline li:visible").count()} lesson`);
  await page.click("#outline li:visible a");
  await page.waitForURL(new RegExp(`l=${ids21[98]}$`));
  await page.waitForLoadState("networkidle");
  say((await text(page, "#where")).startsWith("Lesson 99 of 100") && (await inSight()), `it opens ${await text(page, "#where")}`.slice(0, 60));
  await go(page, `lesson.html?c=21&l=${ids21[0]}`);
  const firstOf21 = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, scrolls: document.querySelector("#body pre")!.scrollWidth > document.querySelector("#body pre")!.clientWidth, focus: (document.querySelector("#body pre") as HTMLElement).tabIndex }));
  say(firstOf21.wide <= 0 && firstOf21.scrolls && firstOf21.focus === 0, `a word of 73 letters and a long line of code: the page is not too wide, the code scrolls in its box and can be reached with Tab`);

  await go(page, "course.html?c=22");
  say(!(await there(page, "#about")) && (await there(page, "#start")), "course 22, no description: the head goes straight from the title to the author");
  await go(page, "course.html?c=23");
  const ids23 = await lessonIds(page, 23);
  say((await text(page, "#title")) === "はじめてのプログラミング" && (await text(page, "#facts")).endsWith("1 lesson"), `course 23: “${await text(page, "#title")}”, ${await text(page, "#facts")}`);
  await page.click("#start");
  await page.waitForURL(new RegExp(`l=${ids23[0]}$`));
  await page.waitForLoadState("networkidle");
  say((await text(page, "#title")) === "変数" && (await text(page, "#finished-title")) === "You finished はじめてのプログラミング" && !(await there(page, "#previous")), `its one lesson “${await text(page, "#title")}” (${await text(page, "#where")}) ends with “${await text(page, "#finished-title")}”`);
  await go(page, "course.html?c=9001");
  const arabic = await page.evaluate(() => ({ title: getComputedStyle(document.querySelector("#title")!).direction, lesson: getComputedStyle(document.querySelector(".chapter li a")!).direction, chapter: getComputedStyle(document.querySelector(".chapter h3")!).direction }));
  say(arabic.title === "rtl" && arabic.chapter === "rtl" && arabic.lesson === "rtl", `course 9001, Arabic: the title and the chapter names run right to left (${JSON.stringify(arabic)})`);
  const ids9001 = await lessonIds(page, 9001);
  await go(page, `lesson.html?c=9001&l=${ids9001[3]}`);
  const arabicLesson = await page.evaluate(() => ({ title: getComputedStyle(document.querySelector("#title")!).direction, list: getComputedStyle(document.querySelector("#body ul")!).direction, code: getComputedStyle(document.querySelector("#body pre")!).direction, right: Math.round(document.querySelector("#body p")!.getBoundingClientRect().right - (() => { const range = document.createRange(); range.selectNodeContents(document.querySelector("#body p")!); return Math.max(...[...range.getClientRects()].map((rect) => rect.right)); })()) }));
  say(arabicLesson.title === "rtl" && arabicLesson.list === "rtl" && arabicLesson.code === "ltr" && arabicLesson.right <= 1, `its lesson: title and list right to left, code left to right, text at the right edge of its column (${JSON.stringify(arabicLesson)})`);
  await go(page, "course.html?c=24");
  const escaped = await page.evaluate(() => ({ title: document.querySelector("#title")!.textContent, tags: document.querySelectorAll("#title b, .by i, .chapter h3 b").length, author: document.querySelector(".by .name")!.textContent, chapter: document.querySelector(".chapter h3")!.textContent }));
  say(escaped.title === '100% <b>&"quotes"' && escaped.tags === 0 && escaped.author === "O'Brien <i>", `course 24: title, author and chapter are shown as written: ${escaped.title} | ${escaped.author} | ${escaped.chapter}`);
  await page.click("#start");
  await page.waitForURL(/lesson\.html/);
  await page.waitForLoadState("networkidle");
  say((await text(page, "#title")) === "% <script>alert(1)</script>" && (await text(page, "#body")).includes("<img src=x onerror=alert(1)>"), `its lesson's title and text too: ${await text(page, "#title")}`);
  await go(page, "course.html?c=26");
  say((await text(page, "#no-lessons h2")) === "This course has no lessons yet" && !(await there(page, "#start")) && (await page.locator('#no-lessons a[href="catalog.html"]').count()) === 1 && (await text(page, "#facts")).endsWith("no lessons yet"), `course 26: “${await text(page, "#no-lessons h2")}”, no Start button, and ${await text(page, "#no-lessons .ways")}`);
  say((await page.locator("#more-list .course").count()) >= 2, `and under it ${await page.locator("#more-list .course").count()} more courses of its topic`);
  await go(page, "lesson.html?c=26&l=1");
  say((await text(page, "h1")) === "This course has no lessons yet" && (await page.locator('.ways a[href="course.html?c=26"]').count()) === 1, `a lesson address in course 26: “${await text(page, "h1")}”, with ${await text(page, ".ways")}`);
  const ids29 = await lessonIds(page, 29);
  await go(page, `lesson.html?c=29&l=${ids29[0]}`);
  const blocks = await page.evaluate(() => ({ h2: !!document.querySelector("#body h2"), h3: !!document.querySelector("#body h3"), list: getComputedStyle(document.querySelector("#body ol")!).listStyleType, callout: !!document.querySelector("#body aside.callout"), code: !!document.querySelector("#body .code pre code"), link: document.querySelector("#body a")!.getAttribute("href") }));
  say(blocks.h2 && blocks.h3 && blocks.list === "decimal" && blocks.callout && blocks.code, `course 29, every kind of block: ${JSON.stringify(blocks)}`);
  await go(page, `lesson.html?c=29&l=${ids29[2]}`);
  say((await page.locator('#body a[href^="javascript"]').count()) === 0, "its “link that runs code” has no link that runs code");
  await go(page, "lesson.html?c=39");
  say(/c=39&l=90$/.test(page.url()), "a lesson address without a lesson opens the first one");

  // ------------------------------------------------------------ Addresses that lead nowhere
  await go(page, "course.html?c=777");
  say((await text(page, "h1")) === "This course is not here" && (await page.locator('.empty a.primary[href="catalog.html"]').count()) === 1 && (await there(page, "#search input")), `an unknown course: “${await text(page, "h1")}” ${await text(page, ".empty p")} Ways on: ${await text(page, ".ways")}, the search box, and ${await page.locator("#more-list .course").count()} newest courses`);
  await go(page, "course.html");
  say((await text(page, "h1")) === "This course is not here", "the course page without a course says the same");
  await go(page, "course.html?c=4001");
  say((await text(page, "h1")) === "This course is not here" && (await page.locator(".ways a").nth(1).getAttribute("href")) === "sign-in.html?next=course.html%3Fc%3D4001", "someone else's draft is “not here” for a reader, with a way to sign in and come back");
  await go(page, "lesson.html?c=777&l=1");
  say((await text(page, "h1")) === "This course is not here", "a lesson of an unknown course says the same");
  await go(page, "lesson.html?c=4002&l=40021");
  say((await text(page, "h1")) === "This course is not here", "a lesson of someone else's draft too");
  await go(page, "lesson.html?c=39&l=5");
  say((await text(page, "h1")) === "This lesson is not here" && (await page.locator('.ways a[href="course.html?c=39"]').count()) === 1 && (await page.locator('.ways a[href="catalog.html"]').count()) === 1 && (await page.locator("#outline li a").count()) === 5, `an unknown lesson: “${await text(page, "h1")}” ${await text(page, ".empty p")} Ways on: ${await text(page, ".ways")}, and the outline`);

  // ------------------------------------------------------------ The author and the admin
  await writeAsRina(page);
  await go(page, "course.html?c=4001");
  say((await text(page, "#state")) === "Only you can see this: it is a draft." && (await page.locator("#change").getAttribute("href")) === "write.html?c=4001", `Rina on her draft: “${await text(page, "#state")}” and “${await text(page, "#change")}” to ${await page.locator("#change").getAttribute("href")}`);
  await go(page, "course.html?c=4003");
  say((await text(page, "#state")) === "Unpublished. Readers can't see this course." && (await there(page, "#change")), `on her unpublished course: “${await text(page, "#state")}”`);
  await go(page, "course.html?c=4004");
  say((await text(page, "#state")) === "Taken off by an admin. Readers can't see this course." && (await page.locator("#state.bad").count()) === 1 && (await there(page, "#change")), `on the one an admin took off: “${await text(page, "#state")}”`);
  await go(page, "course.html?c=3");
  say((await there(page, "#change")) && !(await there(page, "#state")) && (await page.locator(".button.primary").count()) === 1, "on her published course: “Change this course”, no state line, one primary button");
  await go(page, "course.html?c=39");
  say(!(await there(page, "#change")), "on someone else's course: no “Change this course”");
  await go(page, "course.html?c=4002");
  say((await page.locator(".chapter li a").count()) === 1 && (await text(page, "#facts")) === "Frontend, Beginner, 1 lesson", `her draft with one written and one empty lesson shows what readers will get: ${await text(page, "#facts")}`);
  await go(page, "lesson.html?c=4002&l=40021");
  say((await text(page, "#state")) === "Only you can see this: it is a draft." && (await page.locator("#change").getAttribute("href")) === "write-lesson.html?c=4002&l=40021", `a lesson of her draft: “${await text(page, "#state")}” and “${await text(page, "#change")}”`);
  await go(page, "lesson.html?c=4002&l=40022");
  say((await text(page, "h1")) === "This lesson is empty" && (await page.locator(".ways a.primary").getAttribute("href")) === "write-lesson.html?c=4002&l=40022", `her lesson without text: “${await text(page, "h1")}” ${await text(page, ".empty p")} Ways on: ${await text(page, ".ways")}`);
  await go(page, "lesson.html?c=4002&l=40021");
  const made = await page.evaluate(async () => {
    const picture = document.querySelector("#body figure img") as HTMLImageElement;
    await picture.decode().catch(() => {});
    const videos = [...document.querySelectorAll("#body .video")].map((video) => ({ words: video.textContent, shape: +(video.getBoundingClientRect().width / video.getBoundingClientRect().height).toFixed(2) }));
    return { picture: picture.naturalWidth, caption: document.querySelector("#body figcaption")!.textContent, videos, frames: document.querySelectorAll("#body iframe").length, far: document.querySelector("#body .no-picture")?.textContent };
  });
  say(made.picture === 1600 && made.videos.length === 2 && made.videos.every((video) => video.shape === 1.78) && made.frames === 0 && Boolean(made.far), `what the editor makes: a picture (${made.picture} px) with “${made.caption}”, videos drawn as boxes ${JSON.stringify(made.videos)}, and “${made.far}” for a picture from another site`);
  await page.evaluate(() => (window as any).store.signIn("Admin Sari"));
  await go(page, "course.html?c=4005");
  say((await text(page, "h1")) === "This course is not here" && (await page.locator(".ways a").count()) === 1, `the admin on a course that was taken off: “${await text(page, "h1")}”, as for any reader (only its author reads it)`);
  await go(page, "course.html?c=4001");
  say((await text(page, "h1")) === "This course is not here", `the admin on Rina's draft: “${await text(page, "h1")}”`);
  await page.evaluate(() => (window as any).store.signOut());
  say(errors.length === 0, `errors, question boxes and requests to other hosts on the way: ${errors.length}${errors.length ? ` ${errors.slice(0, 4).join(" | ")}` : ""}`);
  await context.close();

  // ------------------------------------------------------------ The phone's outline button
  const pocket = await open("phone", "light");
  const phone = await pocket.newPage();
  const phoneErrors = watch(phone);
  await go(phone, "catalog.html");
  const ids = await lessonIds(phone, 21);
  await go(phone, `lesson.html?c=21&l=${ids[41]}`);
  const top = await phone.evaluate(() => Math.round(document.querySelector("#title")!.getBoundingClientRect().top));
  say((await text(phone, "#open-outline")).startsWith("Lesson 42 of 100") && !(await phone.locator("#outline").isVisible()) && !(await phone.locator("#where").isVisible()), `phone: the outline is behind one button, “${(await text(phone, "#open-outline")).slice(0, 40)}…”; the title starts ${top} px down`);
  await phone.tap("#open-outline");
  await phone.waitForTimeout(250);
  const sheet = await phone.evaluate(() => { const dialog = document.querySelector("#sheet") as HTMLDialogElement; const list = dialog.querySelector(".outline-list")!.getBoundingClientRect(); const now = dialog.querySelector('[aria-current="page"]')!.getBoundingClientRect(); return { open: dialog.open, inSight: now.top >= list.top && now.bottom <= list.bottom && now.bottom <= innerHeight, height: Math.round(dialog.getBoundingClientRect().height) }; });
  say(sheet.open && sheet.inSight, `it opens a sheet ${sheet.height} px high with lesson 42 in sight`);
  await shoot(phone, "app/read-lesson-sheet-phone-light.jpg", false);
  await phone.tap("#close-sheet");
  say(!(await phone.evaluate(() => (document.querySelector("#sheet") as HTMLDialogElement).open)), "Close closes it");
  await phone.tap("#open-outline");
  await phone.keyboard.press("Escape");
  say(!(await phone.evaluate(() => (document.querySelector("#sheet") as HTMLDialogElement).open)) && (await phone.evaluate(() => document.activeElement?.id)) === "open-outline", "Escape closes it too and the cursor is back on the button");
  await phone.tap("#open-outline");
  await phone.fill("#sheet .find input", "step 7");
  const found = await phone.locator("#sheet li:visible").count();
  await phone.tap("#sheet li:visible a >> nth=0");
  await phone.waitForURL(new RegExp(`l=${ids[6]}$`));
  await phone.waitForLoadState("networkidle");
  say(found === 11 && (await text(phone, "#open-outline")).startsWith("Lesson 7 of 100"), `in the sheet “step 7” finds ${found} lessons; the first opens ${(await text(phone, "#open-outline")).slice(0, 15)}`);
  await go(phone, "lesson.html?c=39&l=94");
  say((await phone.locator("#more-list .row").count()) >= 2 && (await phone.locator("#more-list .course").count()) === 0, `at the end of a course a phone gets ${await phone.locator("#more-list .row").count()} more courses as rows`);
  say(phoneErrors.length === 0, `errors on the phone: ${phoneErrors.length}${phoneErrors.length ? ` ${phoneErrors.slice(0, 3).join(" | ")}` : ""}`);
  await pocket.close();

  // ------------------------------------------------------------ How long the lines are, and how big the letters
  for (const width of Object.keys(widths) as Width[]) {
    const window = await open(width, "light");
    const tab = await window.newPage();
    await go(tab, "catalog.html");
    const pages: string[] = [];
    for (const course of [39, 3, 5, 8]) for (const id of await lessonIds(tab, course)) pages.push(`lesson.html?c=${course}&l=${id}`);
    const lines: number[] = [];
    const full: number[] = [];
    let size = 0;
    for (const address of pages) {
      await tab.goto(`${app}/${address}`, { waitUntil: "load" });
      await tab.evaluate(() => document.fonts.ready);
      const got = await tab.evaluate(() => {
        const all: number[] = [];
        const full: number[] = [];
        for (const p of document.querySelectorAll("#body > p")) {
          const top = p.getBoundingClientRect().top;
          const height = parseFloat(getComputedStyle(p).lineHeight);
          const counts: number[] = [];
          const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            for (let at = 0; at < node.nodeValue!.length; at++) {
              range.setStart(node, at);
              range.setEnd(node, at + 1);
              const box = range.getClientRects()[0];
              if (!box) continue;
              const line = Math.floor((box.top + box.height / 2 - top) / height);
              counts[line] = (counts[line] ?? 0) + 1;
            }
          }
          all.push(...counts.filter(Boolean));
          full.push(...counts.filter(Boolean).slice(0, -1));
        }
        return { all, full, size: parseFloat(getComputedStyle(document.querySelector("#body")!).fontSize) };
      });
      lines.push(...got.all);
      full.push(...got.full);
      size = got.size;
    }
    full.sort((a, b) => a - b);
    const longest = Math.max(...lines);
    const middle = full[Math.floor(full.length / 2)]!;
    const want = { wide: 19, desk: 17, phone: 17 }[width];
    say(size === want && longest <= 75 && (width === "phone" || middle >= 60), `${width}: lesson text is ${size} px; over ${pages.length} lessons and ${full.length} full lines the middle line has ${middle} letters, the longest ${longest}`);
    await window.close();
  }

  // ------------------------------------------------------------ Movement from page to page, when it is allowed
  const moving = await open("desk", "light", undefined, true);
  // What each page looked like when the browser first showed it, and which movements ran.
  await moving.addInitScript(() => {
    addEventListener("pagereveal", (event: any) => {
      (window as any).drawnAtReveal = document.querySelector("#title")?.textContent ?? null;
      event.viewTransition?.ready.then(() => { (window as any).movedWith = document.getAnimations().map((each: any) => each.animationName ?? "").filter(Boolean); });
    });
  });
  const film = await moving.newPage();
  const filmErrors = watch(film);
  const arrived = async () => { await film.waitForLoadState("load"); await film.waitForFunction(() => (window as any).arrivedMoving !== undefined); return film.evaluate(() => ({ moving: (window as any).arrivedMoving as boolean, turn: document.documentElement.dataset.turn ?? "" })); };
  await go(film, "catalog.html?topic=Backend");
  await film.click('#shelves .course h3 a:text-is("Intro to Git")');
  await film.waitForURL(/course\.html\?c=39$/);
  const toCourse = await arrived();
  say(toCourse.moving === true, `catalog to course page: arrived moving (${toCourse.moving}); the card and the head share the name c-39`);
  await film.click("#start");
  await film.waitForURL(/l=90$/);
  const toLesson = await arrived();
  say(toLesson.moving === true && toLesson.turn === "", `course page to lesson: arrived moving (${toLesson.moving}), a plain fade`);
  await film.click("#next");
  await film.waitForURL(/l=91$/);
  const onward = await arrived();
  const names = await film.evaluate(() => ({ outline: getComputedStyle(document.querySelector("#outline")!).viewTransitionName, header: getComputedStyle(document.querySelector("#site-header")!).viewTransitionName }));
  say(onward.moving === true && onward.turn === "next" && names.outline === "outline", `lesson to next lesson: arrived moving (${onward.moving}), the page turns “${onward.turn}”, while “${names.outline}” and “${names.header}” stay`);
  await film.waitForFunction(() => (window as any).movedWith !== undefined);
  const film2 = await film.evaluate(() => ({ drawn: (window as any).drawnAtReveal as string, with: [...new Set((window as any).movedWith as string[])] }));
  say(film2.drawn === "Your first commit" && film2.with.includes("leave-left") && film2.with.includes("come-right"), `the lesson was already drawn when the browser showed it (“${film2.drawn}”), and the movements that ran were: ${film2.with.join(", ")}`);
  await film.goBack();
  await film.waitForFunction(() => document.querySelector("#title")?.textContent === "What Git is");
  await film.waitForTimeout(400);
  const backward = await film.evaluate(() => document.documentElement.dataset.turn ?? "");
  say(backward === "previous", `Back to the lesson before: the page turns “${backward}”`);
  await film.keyboard.press("ArrowRight");
  await film.waitForURL(/l=91$/);
  const byArrow = await arrived();
  say(byArrow.moving === true && byArrow.turn === "next", `the right arrow key: arrived moving (${byArrow.moving}), turning “${byArrow.turn}”`);
  say(filmErrors.length === 0, `errors while moving: ${filmErrors.length}${filmErrors.length ? ` ${filmErrors.slice(0, 3).join(" | ")}` : ""}`);
  await moving.close();
}

if (!only || only === "sound") {
  // ------------------------------------------------------------ Every state, three widths, light and dark
  for (const width of Object.keys(widths) as Width[]) {
    for (const mode of ["light", "dark"] as Mode[]) {
      const window = await open(width, mode);
      await window.addInitScript((mode) => localStorage.setItem("proto-mode", mode), mode);
      const tab = await window.newPage();
      const errors = watch(tab);
      await go(tab, "catalog.html");
      const of21 = await lessonIds(tab, 21);
      const of23 = await lessonIds(tab, 23);
      const of29 = await lessonIds(tab, 29);
      const of9001 = await lessonIds(tab, 9001);
      const check = async (state: string, most = 6) => {
        await tab.evaluate(() => document.fonts.ready);
        await tab.waitForTimeout(150);
        await shoot(tab, `app/read-${state}-${width}-${mode}.jpg`, false);
        const got = await soundness(tab);
        const bad = [got.tooWide > 0 && `${got.tooWide}px too wide`, got.low.length && `low contrast: ${got.low.slice(0, 5).join(", ")}`, got.cut.length && `cut letters: ${got.cut.slice(0, 4).join(", ")}`, got.small.length && `small targets: ${got.small.slice(0, 5).join(", ")}`, got.sizes.length > most && `${got.sizes.length} text sizes: ${got.sizes.join(" ")}`].filter(Boolean);
        say(bad.length === 0, `${state}, ${width} ${mode}: ${bad.length ? bad.join("; ") : `sound, ${got.sizes.length} text sizes`}`);
      };
      const states: [string, string][] = [
        ["course", "course.html?c=39"],
        ["course-100", "course.html?c=21"],
        ["course-no-lessons", "course.html?c=26"],
        ["course-no-description", "course.html?c=22"],
        ["course-japanese", "course.html?c=23"],
        ["course-arabic", "course.html?c=9001"],
        ["course-escaped", "course.html?c=24"],
        ["course-not-here", "course.html?c=777"],
        ["lesson-first", "lesson.html?c=39&l=90"],
        ["lesson", "lesson.html?c=39&l=91"],
        ["lesson-last", "lesson.html?c=39&l=94"],
        ["lesson-of-100", `lesson.html?c=21&l=${of21[41]}`],
        ["lesson-long-word", `lesson.html?c=21&l=${of21[0]}`],
        ["lesson-japanese", `lesson.html?c=23&l=${of23[0]}`],
        ["lesson-arabic", `lesson.html?c=9001&l=${of9001[1]}`],
        ["lesson-blocks", `lesson.html?c=29&l=${of29[0]}`],
        ["lesson-not-here", "lesson.html?c=39&l=5"],
        ["lesson-no-lessons", "lesson.html?c=26&l=1"],
      ];
      for (const [state, address] of states) {
        await go(tab, address);
        await check(state);
      }
      // The end of a course, scrolled to where it ends, and the course page after it ("Go on with lesson 5").
      await go(tab, "lesson.html?c=39&l=94");
      await tab.evaluate(() => document.querySelector("#ending")!.scrollIntoView({ block: "center", behavior: "instant" }));
      await check("lesson-end");
      await go(tab, "course.html?c=39");
      await check("course-go-on");
      await go(tab, "course.html?c=21");
      await tab.fill("#find", "zebra");
      await check("course-100-nothing-found");
      await go(tab, "lesson.html?c=39&l=91");
      await tab.locator(".copy").first().click();
      await check("lesson-copied");
      if (width !== "wide" && width !== "desk") {
        await go(tab, `lesson.html?c=21&l=${of21[41]}`);
        await tab.tap("#open-outline");
        await tab.waitForTimeout(250);
        await check("lesson-sheet");
      }
      // What only an author sees.
      await writeAsRina(tab);
      for (const [state, address] of [["course-draft", "course.html?c=4002"], ["course-taken-off", "course.html?c=4004"], ["course-own", "course.html?c=3"], ["lesson-from-editor", "lesson.html?c=4002&l=40021"]] as const) {
        await go(tab, address);
        await check(state);
      }
      say(errors.length === 0, `errors and requests to other hosts, ${width} ${mode}: ${errors.length}${errors.length ? ` ${errors.slice(0, 3).join(" | ")}` : ""}`);
      await window.close();
    }
  }
}
await close();
console.log(wrong ? `${wrong} of ${steps} not as expected` : `all as expected (${steps} steps)`);
