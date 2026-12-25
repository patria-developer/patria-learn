/**
 * Uses the member's pages of the prototype the way a member would and says what happened: signing in, My courses,
 * starting a course, writing it (chapters, lessons, what it is about), publishing, changing a published course,
 * unpublishing, a course taken off, deleting, the limits, the cover step, and everyone who may not open a page.
 * It counts the presses and fields from "Write a course" to the first word of a lesson, and from there to "Published".
 * Then it checks every page state at three widths in light and dark, and takes pictures into shots/app/.
 * `bun docs/prototype/tools/try-write.ts` ends with "all as expected" or a count.
 */
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { close, docs, here, open, shoot, soundness, widths, type Mode, type Width } from "./lib";

const at = `${docs}/prototype/app`;
let wrong = 0;
let steps = 0;
const say = (ok: boolean, what: string) => { steps++; if (!ok) wrong++; console.log(`${ok ? "ok  " : "WRONG"} ${what}`); };
const errors: string[] = [];
/** Only my own pages count: the lesson editor, the course page and the catalog belong to others. */
const mine = (url: string) => /\/app\/(sign-in|my-courses|write|cover)\.html/.test(url);
function watch(page: Page) {
  page.on("pageerror", (error) => mine(page.url()) && errors.push(`${page.url().split("/").pop()}: ${error.message}`));
  page.on("console", (message) => message.type() === "error" && mine(page.url()) && errors.push(`${page.url().split("/").pop()}: ${message.text()}`));
  page.on("request", (request) => !request.url().startsWith(docs) && !/^(data|blob):/.test(request.url()) && errors.push(`asked the internet for ${request.url()}`));
}
const saved = (page: Page) => page.waitForFunction(() => document.querySelector("#saving")?.textContent === "Saved");
const shown = (page: Page) => page.evaluate(() => [...document.querySelectorAll("#chapters .chapter")].map((chapter) => [...chapter.querySelectorAll(".lesson .main a")].map((a) => a.textContent)));
const kept = (page: Page, id: number) => page.evaluate((id) => (window as any).store.working(id).chapters.map((chapter: any) => chapter.lessons.map((lesson: any) => lesson.title)), id);
const long = "A member with a rather long name, Raden Mas Haryo Kusumaningrat";
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Signs in as in the practice step. A name over 60 letters (the author of course 21) is cut there, so it goes into the browser's memory directly: the next page that opens is theirs. */
const as = (page: Page, name: string | null) =>
  page.evaluate((name) => {
    const store = (window as any).store;
    if (!name) return store.signOut();
    if (name.length <= 60) return store.signIn(name);
    store.signOut();
    localStorage.setItem("proto-app", JSON.stringify({ ...JSON.parse(localStorage.getItem("proto-app") ?? "{}"), me: { name, admin: false } }));
  }, name);
const tabsOf = (page: Page) => page.locator("#tabs a").evaluateAll((all) => all.map((a) => `${a.childNodes[0]!.textContent} ${a.querySelector("small")!.textContent}`));

/* ---------- 1. A new member, Budi: from the catalog to a published course ---------- */
{
  const context = await open("desk", "light");
  const page = await context.newPage();
  watch(page);
  let presses = 0;
  let fields = 0;

  await page.goto(`${at}/catalog.html`, { waitUntil: "networkidle" });
  // Nobody is signed in: the catalog's way to writing is the header's "Write a course" when it has one, or an empty topic's "Write the first one".
  const way = page.locator('.site-header a[href="write.html"]').or(page.locator('main a[href="write.html"]')).first();
  const wayText = (await way.innerText()).trim();
  await way.click(); presses++;
  await page.waitForURL(/sign-in\.html\?next=write\.html/);
  say(true, `press 1, “${wayText}” on the catalog, leads a visitor to ${page.url().split("/").pop()}`);
  say((await page.locator("#lead").innerText()) === "Then you can start your course." && (await page.locator("#google").isVisible()), `the sign-in page says “${await page.locator("#lead").innerText()}” and has one button`);
  await shoot(page, "app/write-sign-in-desk-light.jpg", false);
  await page.getByRole("button", { name: "Continue with Google" }).click(); presses++;
  say((await page.locator("dialog.practice .note").innerText()).includes("Google's own page") && (await page.locator("dialog.practice .person").count()) === 2, "press 2, Continue with Google, opens the practice step, marked as standing in for Google's own page, with Rina and Admin Sari");
  await shoot(page, "app/write-sign-in-practice-desk-light.jpg", false);
  await page.getByLabel("Another name").fill("Budi");
  await page.getByRole("button", { name: "Sign in with this name" }).click(); presses++;
  say((await page.locator("dialog.practice .busy").innerText()).startsWith("Signing in"), "press 3, Sign in with this name: the button says Signing in… (on the real site this press is choosing your Google account, and no name is typed)");
  await page.waitForURL(/\/write\.html$/);
  say((await page.evaluate(() => document.activeElement?.id)) === "new-title" && (await page.locator(".site-header .account").count()) === 1, "Budi lands on the new course page, signed in, with the cursor already in the title field");
  await shoot(page, "app/write-new-desk-light.jpg", false);

  // The field's own states, not on the shortest way.
  await page.click("#new-go");
  say((await page.locator("#new-problem").innerText()) === "Give the course a title." && page.url().endsWith("write.html"), "Start the course without a title: “Give the course a title.”, and nothing is made");
  await page.fill("#new-title", "Batik patterns for beginners");
  say((await page.locator("#new-card h3").innerText()) === "Batik patterns for beginners" && (await page.locator("#new-problem").isHidden()), "typing the title fills the card beside the field and clears the problem");
  await page.evaluate(() => (window as any).store.failNext(true));
  await page.click("#new-go");
  await page.waitForFunction(() => document.querySelector("#new-answer")?.textContent);
  say(/did not go through/.test(await page.locator("#new-answer").innerText()) && (await page.inputValue("#new-title")) === "Batik patterns for beginners" && (await page.evaluate(() => (window as any).store.mine().length)) === 0, `when the server fails: “${await page.locator("#new-answer").innerText()}”, the title stays and no course was made`);

  fields++; // the title
  await page.click("#new-go"); presses++;
  say((await page.locator("#new-go").innerText()) .replace("…", "") === "Starting" && (await page.locator("#new-go").isDisabled()), "press 4, Start the course: the button says Starting… and can't be pressed twice");
  await page.waitForURL(/write\.html\?c=\d+$/);
  await page.waitForLoadState("networkidle");
  const id = Number(/c=(\d+)/.exec(page.url())![1]);
  const c = String(id);
  const focused = () => page.evaluate(() => { const el = document.activeElement as HTMLInputElement | null; return `${el?.closest("form")?.dataset.add ?? ""}:${el?.placeholder ?? ""}`; });
  const empty = await page.evaluate((id) => { const course = (window as any).store?.get(id); return course && { state: course.state, chapters: course.chapters.length }; }, id);
  say(empty?.state === "draft" && empty.chapters === 0 && (await focused()) === "chapter:Chapter title", `the course page opens on a new draft with nothing made for the author (${page.url().split("/").pop()}), and the cursor waits in Chapter title`);
  await page.keyboard.type("Before you start"); fields++;
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => (document.activeElement as HTMLInputElement | null)?.placeholder === "Lesson title");
  say((await focused()) === "lesson:Lesson title" && (await page.locator(".chapter .h3").innerText()).includes("Before you start"), "Enter adds the chapter and puts the cursor in its Lesson title");
  await page.keyboard.type("What batik is"); fields++;
  await page.keyboard.press("Enter");
  await page.waitForSelector(".lesson .write.primary");
  say((await focused()) === "lesson:Lesson title" && (await page.locator(".lesson .write").count()) === 1, "Enter adds the lesson, keeps the cursor there for the next one, and the lesson gets the page's main button: Write");
  await shoot(page, "app/write-outline-first-desk-light.jpg", false);
  await page.click(".lesson .write.primary"); presses++;
  await page.waitForURL(/write-lesson\.html\?c=\d+&l=\d+/);
  const l = /l=(\d+)/.exec(page.url())![1]!;
  const made = await page.evaluate((id) => { const course = (window as any).store?.get(id); return course && { state: course.state, chapters: course.chapters.map((chapter: any) => [chapter.title, chapter.lessons.map((lesson: any) => [lesson.id, lesson.title])]) }; }, id);
  say(made?.state === "draft" && same(made.chapters, [["Before you start", [[Number(l), "What batik is"]]]]), `press 5, Write, opens the lesson editor on that lesson (${page.url().split("/").pop()}): ${JSON.stringify(made?.chapters)}`);
  console.log(`     COUNT from “${wayText}” to the first word of a lesson: ${presses} presses and ${fields} fields (course, chapter and lesson title). Today: 10 presses and 3 fields.`);
  const toFirstWord = presses;

  // The lesson editor is another page of the prototype: its work is done here through the store, three lessons with text.
  // Its way back to the course is one press; when that link is not there the address is opened, and the press still counts.
  const back = page.locator(`a[href="write.html?c=${id}"]`).first();
  const hasBack = (await back.count()) > 0;
  if (hasBack) { await back.click(); await page.waitForURL(new RegExp(`write\\.html\\?c=${id}$`)); await page.waitForLoadState("networkidle"); }
  else await page.goto(`${at}/write.html?c=${id}`, { waitUntil: "networkidle" });
  presses++;
  console.log(`     the way back from the lesson editor: ${hasBack ? "its link to the course, pressed" : "no link found, the address was opened instead"}`);
  say((await page.locator("#title").innerText()) === "Batik patterns for beginners" && (await page.locator("#is .state").innerText()) === "Draft" && (await page.locator(".lesson .main a").innerText()) === "What batik is" && (await page.locator(".lesson .meta").innerText()) === "Empty, readers don't see it", "the course page shows the title, Draft, and the first lesson, “Empty, readers don't see it”");
  await page.click("#primary");
  const first = await page.locator("#problems li").allInnerTexts();
  say(first.length === 3 && (await page.locator("#problems").isVisible()), `Publish on the empty course lists what is missing: ${first.join(" | ")}`);
  await page.locator("#problems a", { hasText: "Write at least one lesson" }).click();
  say((await page.evaluate(() => document.activeElement?.getAttribute("href") ?? "")).startsWith("write-lesson.html"), "pressing “Write at least one lesson” puts the cursor on the empty lesson's title, one Enter from its editor");
  await page.evaluate(({ id, l }) => {
    const store = (window as any).store;
    const course = store.working(id);
    course.chapters[0].lessons = [
      { id: l, title: "What batik is", html: "<p>Batik is cloth dyed with wax as a resist.</p>" },
      { id: store.newId(), title: "Your first motif", html: "<p>Start with the kawung: four ovals around a point.</p>" },
      { id: store.newId(), title: "Wax and dye", html: "<p>Wax keeps the dye out. What you cover stays light.</p>" },
    ];
    store.keep(id, course);
  }, { id, l: Number(l) });
  await page.reload({ waitUntil: "networkidle" });
  say((await page.locator(".lesson").count()) === 3 && (await page.locator(".lesson[data-empty]").count()) === 0, "back from writing: three lessons, none empty");
  await page.click("#primary");
  const second = await page.locator("#problems li").allInnerTexts();
  say(second.length === 2 && /description/.test(second[0]!) && /topic/.test(second[1]!), `Publish now asks for two things: ${second.join(" | ")}`);
  await shoot(page, "app/write-problems-desk-light.jpg", false);
  await page.locator("#problems a").first().click();
  say((await page.evaluate(() => document.activeElement?.id)) === "f-description", "pressing the first one puts the cursor in the description");
  await page.keyboard.type("Draw your first batik motif and learn what wax does.");
  fields++;
  say((await page.locator("#problems li").count()) === 1 && (await page.locator("#f-left").innerText()) === "248 letters left", `typing the description takes it off the list, and the field counts down: ${await page.locator("#f-left").innerText()}`);
  await page.selectOption("#f-topic", "Design");
  fields++;
  say(await page.locator("#problems").isHidden(), "choosing a topic empties the list, and it goes away");
  await page.click("#primary"); presses++;
  say((await page.locator("#primary").innerText()) .replace("…", "") === "Publishing" && (await page.locator("#primary").isDisabled()), "Publish: the button says Publishing… and can't be pressed twice");
  await page.waitForSelector("#answer a");
  const answer = await page.locator("#answer").innerText();
  const links = await page.locator("#answer a").evaluateAll((all) => all.map((a) => `${a.textContent} → ${a.getAttribute("href")}`));
  say(/^Published\. It is on the catalog now\./.test(answer) && same(links, [`See what readers see → course.html?c=${id}`, "Back to my courses → my-courses.html"]), `then: ${answer.replace(/\n/g, " · ")}`);
  say((await page.locator("#is .state").innerText()) === "Published" && (await page.locator("#primary").innerText()) === "Save changes" && (await page.locator("#primary").isDisabled()) && (await page.locator("#unpublish").isVisible()), "the state is Published, the button is now Save changes (nothing to save yet), with Unpublish beside it");
  await shoot(page, "app/write-published-desk-light.jpg", false);
  console.log(`     COUNT from the first word to Published: ${presses - toFirstWord} presses (back to the course, Publish) and ${fields - 3} fields (description, topic). In all ${presses} presses and ${fields} fields; today the shortest way is 12 presses, and the first course took 16.`);

  await page.goto(`${at}/catalog.html`, { waitUntil: "networkidle" });
  say((await page.locator("#front h2").innerText()) === "Batik patterns for beginners", `the catalog's front table shows it as the newest course: “${await page.locator("#front h2").innerText()}”`);
  await page.goto(`${at}/my-courses.html`, { waitUntil: "networkidle" });
  const row = await page.locator("#rows .row").first().innerText();
  say((await page.locator("#rows .row").count()) === 1 && /Batik patterns for beginners/.test(row) && /Published/.test(row) && /3 lessons/.test(row) && /See what readers see/.test(row), `My courses has it: ${row.replace(/\s*\n\s*/g, " · ")}`);
  await context.close();
}

/* ---------- 2. Signing in: cancelled, a known member, already signed in, a page that needs a member ---------- */
const context = await open("desk", "light");
const page = await context.newPage();
watch(page);
{
  await page.goto(`${at}/sign-in.html`, { waitUntil: "networkidle" });
  await page.click("#google");
  await page.locator("dialog.practice #cancel").click();
  say((await page.locator("#said").innerText()) === "You did not sign in." && (await page.locator("#google").isVisible()) && (await page.locator("dialog").count()) === 0 && (await page.evaluate(() => document.activeElement?.id)) === "google", "Cancel in the practice step: “You did not sign in.”, and the button is there again with the cursor on it");
  await shoot(page, "app/write-sign-in-cancelled-desk-light.jpg", false);
  await page.click("#google");
  say((await page.locator("#said").innerText()) === "", "pressing the button again takes the message away");
  await page.keyboard.press("Escape");
  say((await page.locator("#said").innerText()) === "You did not sign in." && (await page.locator("dialog").count()) === 0, "Escape cancels too");
  await page.click("#google");
  await page.getByRole("button", { name: "Sign in with this name" }).click();
  say((await page.locator("#name-problem").innerText()) === "Type a name first." && page.url().includes("sign-in.html"), "Sign in with this name without a name: “Type a name first.”");
  await page.locator('dialog.practice .person[data-name="Rina"]').click();
  await page.waitForURL(/my-courses\.html$/);
  say((await page.evaluate(() => (window as any).store.me()?.name)) === "Rina", "choosing Rina signs in and opens My courses, the page it goes to when nothing else was asked");
  await page.goto(`${at}/sign-in.html?next=${encodeURIComponent("write.html?c=4002")}`);
  await page.waitForURL(/write\.html\?c=4002$/);
  say(true, "already signed in: the sign-in page goes on to the page asked for at once");
  await page.goto(`${at}/sign-in.html?next=${encodeURIComponent("https://example.com/")}`);
  await page.waitForURL(/my-courses\.html$/);
  say(true, "an address of another site as the next page is not followed: My courses opens");
  await as(page, null);
  await page.goto(`${at}/write.html?c=3`);
  await page.waitForURL(/sign-in\.html\?next=write\.html%3Fc%3D3$/);
  say((await page.locator("#lead").innerText()) === "Then you can go on writing.", `a visitor who opens write.html?c=3 is sent to sign in first (${page.url().split("/").pop()})`);
  await page.click("#google");
  await page.locator('dialog.practice .person[data-name="Rina"]').click();
  await page.waitForURL(/write\.html\?c=3$/);
  say((await page.locator("#title").innerText()) === "Responsive layouts with CSS Grid", "and after signing in as Rina the course opens");
}

/* ---------- 3. My courses ---------- */
{
  await page.goto(`${at}/my-courses.html`, { waitUntil: "networkidle" });
  const tabs = await tabsOf(page);
  say(same(tabs, ["All 7", "Drafts 2", "Published 3", "Unpublished 1", "Taken off 1"]), `the filter by state, with counts: ${tabs.join(", ")}`);
  const titles = () => page.locator("#rows .row h3").allInnerTexts();
  say(same((await titles()).slice(0, 2), ["Draft about Git", "Animation with CSS"]) && (await page.inputValue("#order")) === "changed", `ordered by last change: ${(await titles()).join(", ")}`);
  const cells = await page.locator("#rows .row").nth(1).innerText();
  say(/2 lessons, 1 empty/.test(cells) && /Changed 7 hours ago/.test(cells) && /Draft/.test(cells), `a row says its state, its lessons and when it changed: ${cells.replace(/\s*\n\s*/g, " · ")}`);
  for (const [tab, address, n] of [["Drafts", "?state=drafts", 2], ["Published", "?state=published", 3], ["Unpublished", "?state=unpublished", 1], ["Taken off", "?state=taken-off", 1]] as const) {
    await page.locator("#tabs a", { hasText: new RegExp(`^${tab}`) }).click();
    const states = await page.locator("#rows .row .how .state").allInnerTexts();
    say(page.url().endsWith(address) && states.length === n && new Set(states).size === 1 && (await page.locator('#tabs a[aria-current="true"]').innerText()).startsWith(tab), `${tab}: ${n} ${n === 1 ? "course" : "courses"} (${(await titles()).join(", ")}), address ${address}`);
  }
  await page.goBack();
  say(page.url().endsWith("?state=unpublished") && (await titles()).join() === "Naming CSS classes", "Back returns to the tab before");
  await page.locator("#tabs a", { hasText: /^Published/ }).click();
  say((await page.locator("#rows .row > .see").count()) === 3 && (await page.locator("#rows .row > .see").first().getAttribute("href")) === "course.html?c=3", "each published course has “See what readers see”");
  await page.selectOption("#order", "title");
  say(page.url().endsWith("?state=published&order=title") && same(await titles(), ["Keyboard friendly pages", "Responsive layouts with CSS Grid", "Semantic HTML"]), `ordered by title: ${(await titles()).join(", ")}`);
  await page.locator("#tabs a", { hasText: /^All/ }).click();
  say(same((await titles()).slice(0, 3), ["Animation with CSS", "Draft about Git", "Keyboard friendly pages"]) && page.url().endsWith("?order=title"), "the order stays when the filter changes");
  await shoot(page, "app/write-my-courses-by-title-desk-light.jpg", false);
  await page.goto(`${at}/my-courses.html`, { waitUntil: "networkidle" });
  await page.locator("#rows .row h3 a", { hasText: "Animation with CSS" }).click();
  await page.waitForURL(/write\.html\?c=4002$/);
  say(true, "a course's title opens it for writing");
  await page.goBack();
  await page.waitForURL(/my-courses\.html$/);
  say((await page.locator("#rows .row").count()) === 7, "Back from the course returns to My courses");
}

/* ---------- 4. Writing a course: Animation with CSS, a draft ---------- */
{
  await page.goto(`${at}/write.html?c=4002`, { waitUntil: "networkidle" });
  say(same(await shown(page), [["Your first transition", "Easing"]]) && (await page.locator("#counts").innerText()) === "1 chapter, 2 lessons" && (await page.locator('[data-lesson="40022"] .meta').innerText()) === "Empty, readers don't see it", "the draft opens with its chapter and two lessons; Easing is “Empty, readers don't see it”");
  say((await page.locator("#head .crumbs").innerText()).replace(/\s+/g, " ") === "My courses / Animation with CSS" && (await page.locator("#head").evaluate((el) => (el as HTMLElement).style.viewTransitionName)) === "m-4002", "the head has the crumbs My courses / title, and moves as m-4002");
  say((await page.locator('[data-lesson="40021"] .main a').getAttribute("href")) === "write-lesson.html?c=4002&l=40021", "a lesson's title leads to its editor: write-lesson.html?c=4002&l=40021");

  // Saving by itself, and failing.
  await page.fill("#f-title", "Animation with CSS, gently");
  say((await page.locator("#saving").innerText()) === "Saving…" && (await page.locator("#title").innerText()) === "Animation with CSS, gently" && (await page.locator("#crumb").innerText()) === "Animation with CSS, gently", "typing in the title: the line says Saving… at once, and the head and the crumbs follow");
  await saved(page);
  say((await page.evaluate(() => (window as any).store.get(4002).title)) === "Animation with CSS, gently", "a moment later it says Saved, and the store has the new title");
  await page.locator("#fail").click();
  say((await page.locator("#fail").innerText()) === "The next save will fail", "the footer's “Make the next save fail” is on");
  await page.fill("#f-description", "Move things without a library.");
  await page.waitForSelector("#saving.bad");
  say(/^Not saved\. Your words are still here\./.test(await page.locator("#saving").innerText()) && (await page.inputValue("#f-description")) === "Move things without a library." && (await page.evaluate(() => (window as any).store.get(4002).description)) !== "Move things without a library.", `the save fails: “${(await page.locator("#saving").innerText()).replace(/\s+/g, " ")}”, the words stay in the field, the store has the old ones`);
  await shoot(page, "app/write-not-saved-desk-light.jpg", false);
  await page.locator("#saving button").click();
  await saved(page);
  say((await page.evaluate(() => (window as any).store.get(4002).description)) === "Move things without a library.", "Try again saves it");

  // Level, topic.
  await page.check('#f-level input[value="Intermediate"]');
  await page.selectOption("#f-topic", "Design");
  await saved(page);
  say(same(await page.evaluate(() => { const course = (window as any).store.get(4002); return [course.level, course.topic]; }), ["Intermediate", "Design"]) && (await page.locator("#f-cover .tags").innerText()) === "Design, Intermediate", "level and topic save, and the card under Cover shows them");
  say(same(await page.locator("#f-topic option").allInnerTexts(), ["Choose a topic", "Frontend", "Backend", "Mobile", "Design", "English", "Bahasa Indonesia", "Other"]), "the topics are the visible ones (Data, which the admin hid, is not offered)");

  // Adding.
  await page.locator('[data-chapter="4002-1"] form .input').fill("Keyframes");
  await page.keyboard.press("Enter");
  say(same(await shown(page), [["Your first transition", "Easing", "Keyframes"]]) && (await page.evaluate(() => document.activeElement?.getAttribute("placeholder"))) === "Lesson title", "a lesson title and Enter adds the lesson; the cursor stays in the field for the next one");
  await page.locator('[data-chapter="4002-1"] form button').click();
  say((await page.locator('[data-chapter="4002-1"] form .problem').innerText()) === "Type a title first.", "Add lesson without a title: “Type a title first.”");
  await page.fill("#add-chapter .input", "Going further");
  await page.locator("#add-chapter button").click();
  const newChapter = await page.locator(".chapter").nth(1).getAttribute("data-chapter");
  say((await page.locator(".chapter").count()) === 2 && (await page.evaluate(() => document.activeElement?.closest(".chapter")?.querySelector("h3 bdi")?.textContent)) === "Going further" && (await page.locator(".chapter").nth(1).locator(".none").innerText()).startsWith("No lessons yet"), "Add chapter: the chapter is there, says it has no lessons yet, and the cursor is in its lesson title field");
  await page.keyboard.type("Scroll animations");
  await page.keyboard.press("Enter");
  await saved(page);
  say(same(await kept(page, 4002), [["Your first transition", "Easing", "Keyframes"], ["Scroll animations"]]), `saved: ${JSON.stringify(await kept(page, 4002))}`);

  // Renaming in place.
  await page.locator('[data-lesson="40022"] [data-do="rename"]').click();
  say((await page.evaluate(() => { const field = document.activeElement as HTMLInputElement; return field.classList.contains("rename") && field.value === "Easing" && field.selectionEnd === 6; })), "Rename turns the lesson's title into a field, with the title selected");
  await page.keyboard.type("Easing curves");
  await page.keyboard.press("Enter");
  say(same((await shown(page))[0], ["Your first transition", "Easing curves", "Keyframes"]) && (await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))) === "Rename “Easing curves”", "Enter keeps the new title, and the cursor is back on the Rename button");
  await page.locator('[data-chapter="4002-1"] > .chapter-head [data-do="rename"]').click();
  await page.keyboard.type("Something else");
  await page.keyboard.press("Escape");
  say((await page.locator('[data-chapter="4002-1"] h3 bdi').innerText()) === "Transitions", "Escape while renaming the chapter leaves it as it was");
  await page.locator('[data-chapter="4002-1"] > .chapter-head [data-do="rename"]').click();
  await page.keyboard.type("Transitions first");
  await page.locator("#f-title").click();
  say((await page.locator('[data-chapter="4002-1"] h3 bdi').innerText()) === "Transitions first", "leaving the field by pressing elsewhere keeps the new chapter title");

  // Reordering with the keyboard.
  await page.locator('[data-lesson="40022"] .grip').focus();
  await page.keyboard.press("ArrowUp");
  say(same((await shown(page))[0], ["Easing curves", "Your first transition", "Keyframes"]) && (await page.evaluate(() => document.activeElement?.closest("[data-lesson]")?.getAttribute("data-lesson"))) === "40022", `Arrow up on a lesson's grip moves it up and the cursor stays on it; said to a screen reader: ${await page.locator("#moved").innerText()}`);
  await page.keyboard.press("ArrowUp");
  say(same((await shown(page))[0], ["Easing curves", "Your first transition", "Keyframes"]), "at the very top Arrow up does nothing");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  say(same(await shown(page), [["Your first transition", "Keyframes"], ["Easing curves", "Scroll animations"]]), `Arrow down past the end of a chapter moves the lesson into the next chapter: ${await page.locator("#moved").innerText()}`);
  await page.locator('[data-lesson="40022"] [data-do="up"]').click();
  say(same(await shown(page), [["Your first transition", "Keyframes", "Easing curves"], ["Scroll animations"]]) && (await page.evaluate(() => document.activeElement?.getAttribute("aria-label"))) === "Move “Easing curves” up", "the Move up button at the top of a chapter moves the lesson to the end of the chapter before; the cursor stays on the button");
  say((await page.locator('[data-lesson="40021"] [data-do="up"]').isDisabled()) && (await page.locator(`[data-chapter="${newChapter}"] .lesson [data-do="down"]`).isDisabled()), "Move up on the first lesson and Move down on the last can't be pressed");
  await page.locator(`[data-chapter="${newChapter}"] > .chapter-head .grip`).focus();
  await page.keyboard.press("ArrowUp");
  say(same(await shown(page), [["Scroll animations"], ["Your first transition", "Keyframes", "Easing curves"]]), `Arrow up on a chapter's grip moves the chapter: ${await page.locator("#moved").innerText()}`);
  await page.locator(`[data-chapter="${newChapter}"] > .chapter-head [data-do="down"]`).click();
  say(same(await shown(page), [["Your first transition", "Keyframes", "Easing curves"], ["Scroll animations"]]), "the chapter's Move down button moves it back");

  // Reordering by dragging.
  const middle = async (selector: string) => { const box = (await page.locator(selector).boundingBox())!; return { x: box.x + box.width / 2, y: box.y + box.height / 2, top: box.y, bottom: box.y + box.height }; };
  let from = await middle('[data-lesson="40021"] .grip');
  let to = await middle('[data-lesson="40022"]');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, to.bottom - 4, { steps: 6 });
  say((await page.locator(".drop-line").isVisible()) && (await page.locator('[data-lesson="40021"]').evaluate((el) => el.classList.contains("lifted"))), "dragging a lesson by its grip: it fades where it was and a line shows where it will land");
  await shoot(page, "app/write-dragging-desk-light.jpg", false);
  await page.mouse.up();
  say(same((await shown(page))[0], ["Keyframes", "Easing curves", "Your first transition"]) && (await page.locator(".drop-line").isHidden()), `letting go below the last lesson puts it there: ${JSON.stringify((await shown(page))[0])}`);
  from = await middle('[data-lesson="40021"] .grip');
  to = await middle(`[data-chapter="${newChapter}"] .lesson`);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, to.top + 4, { steps: 6 });
  await page.mouse.up();
  say(same(await shown(page), [["Keyframes", "Easing curves"], ["Your first transition", "Scroll animations"]]), `dragging a lesson into another chapter: ${JSON.stringify(await shown(page))}`);
  from = await middle(`[data-chapter="${newChapter}"] > .chapter-head .grip`);
  to = await middle('[data-chapter="4002-1"] > .chapter-head');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, to.top - 2, { steps: 6 });
  await page.mouse.up();
  say(same(await shown(page), [["Your first transition", "Scroll animations"], ["Keyframes", "Easing curves"]]), `dragging a chapter above the other: ${JSON.stringify(await shown(page))}`);
  from = await middle('[data-lesson="40021"] .grip');
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y + 120, { steps: 4 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  say(same((await shown(page))[0], ["Your first transition", "Scroll animations"]) && (await page.locator(".lifted").count()) === 0, "Escape while dragging puts it back");
  await saved(page);
  say(same(await kept(page, 4002), await shown(page)), "all of it is saved as shown");

  // Deleting.
  await page.locator('[data-lesson="40021"] [data-do="delete"]').click();
  say((await page.locator("dialog.ask h2").innerText()) === "Delete the lesson “Your first transition”?" && (await page.locator("dialog.ask p").innerText()) === "Its text is deleted too.", `deleting a lesson with text asks first: ${await page.locator("dialog.ask h2").innerText()} ${await page.locator("dialog.ask p").innerText()}`);
  await page.locator("dialog.ask button", { hasText: "Cancel" }).click();
  say((await page.locator(".lesson").count()) === 4, "Cancel keeps it");
  await page.locator('[data-lesson="40022"] [data-do="delete"]').click();
  say((await page.locator("dialog").count()) === 0 && (await page.locator(".lesson").count()) === 3, "an empty lesson is deleted at once");
  await page.locator(`[data-chapter="${newChapter}"] > .chapter-head [data-do="delete"]`).click();
  say((await page.locator("dialog.ask h2").innerText()) === "Delete the chapter “Going further”?" && (await page.locator("dialog.ask p").innerText()) === "Its 2 lessons are deleted too.", `deleting a chapter with lessons asks first: ${await page.locator("dialog.ask p").innerText()}`);
  await page.locator("dialog.ask button", { hasText: "Delete chapter" }).click();
  await saved(page);
  say(same(await kept(page, 4002), [["Keyframes"]]), `after Delete chapter: ${JSON.stringify(await kept(page, 4002))}`);
  await page.locator('[data-lesson] [data-do="delete"]').click();
  await page.locator('[data-chapter="4002-1"] > .chapter-head [data-do="delete"]').click();
  say((await page.locator("dialog").count()) === 0 && (await page.locator("#after > p").innerText()).startsWith("This course has no chapters yet") && (await page.evaluate(() => document.activeElement?.getAttribute("placeholder"))) === "Chapter title", "an empty chapter is deleted at once; without chapters the page says so and the cursor is in the chapter title field");
  await saved(page);
}

/* ---------- 5. Publishing with something missing, and deleting a draft ---------- */
{
  await page.goto(`${at}/write.html?c=4001`, { waitUntil: "networkidle" });
  await page.click("#primary");
  say(same(await page.locator("#problems li").allInnerTexts(), ["Add a short description. Readers see it in the catalog."]) && (await page.evaluate(() => document.activeElement?.id)) === "problems" && (await page.evaluate(() => (window as any).store.get(4001).state)) === "draft", "Draft about Git has no description: Publish lists it and publishes nothing");
  await page.locator("#fail").click();
  await page.locator("#problems a").click();
  say((await page.evaluate(() => document.activeElement?.id)) === "f-description", "the problem is a link that puts the cursor in the description");
  await page.keyboard.type("Save your work with Git.");
  await page.click("#primary");
  await page.waitForFunction(() => document.querySelector("#answer.bad")?.textContent);
  say(/did not go through/.test(await page.locator("#answer").innerText()) && (await page.evaluate(() => (window as any).store.get(4001).state)) === "draft", `Publish while the server fails: “${await page.locator("#answer").innerText()}”, and it stays a draft`);
  await page.locator("#saving button").click();
  await saved(page);
  await page.locator("#delete").click();
  say((await page.locator("dialog.ask h2").innerText()) === "Delete “Draft about Git”?" && /can't be undone/.test(await page.locator("dialog.ask p").innerText()), `Delete course asks first: ${await page.locator("dialog.ask h2").innerText()} ${await page.locator("dialog.ask p").innerText()}`);
  await page.locator("dialog.ask button", { hasText: "Cancel" }).click();
  say(page.url().endsWith("write.html?c=4001"), "Cancel keeps the course");
  await page.locator("#delete").click();
  await page.locator("dialog.ask button", { hasText: "Delete course" }).click();
  say((await page.locator("#delete").innerText()) .replace("…", "") === "Deleting", "Delete course: the button says Deleting…");
  await page.waitForURL(/my-courses\.html$/);
  say((await page.locator("#answer").innerText()) === "Deleted “Draft about Git”." && (await page.locator("#rows .row").count()) === 6 && (await tabsOf(page))[1] === "Drafts 1", `then My courses says “${await page.locator("#answer").innerText()}” and has one draft less`);
  await page.goto(`${at}/write.html?c=4001`, { waitUntil: "networkidle" });
  say((await page.locator("#refused h1").innerText()) === "There is no course of yours here" && (await page.locator("#refused a").first().getAttribute("href")) === "my-courses.html", "the deleted course's address says there is no course of yours here, with a way to My courses");
}

/* ---------- 6. A published course: changes are not live before "Save changes"; unpublish; publish again ---------- */
{
  await page.goto(`${at}/write.html?c=3`, { waitUntil: "networkidle" });
  const before = await page.evaluate(() => (window as any).store.get(3).description);
  say((await page.locator("#primary").innerText()) === "Save changes" && (await page.locator("#primary").isDisabled()) && (await page.locator("#live").innerText()) === "" && (await page.locator("#see").innerText()) === "See what readers see", "a published course: Save changes has nothing to save, and no sentence says so");
  await page.fill("#f-description", "Layouts for every screen, with less code.");
  await saved(page);
  const split = await page.evaluate(() => { const store = (window as any).store; return { readers: store.get(3).description, author: store.working(3).description, waiting: store.hasChanges(3), catalog: store.published().find((course: any) => course.id === 3).description }; });
  say(split.readers === before && split.catalog === before && split.author === "Layouts for every screen, with less code." && split.waiting, `after the change saved itself, readers still get “${split.readers}” (store.get and the catalog) and the author's copy has “${split.author}”`);
  say((await page.locator("#live").innerText()).startsWith("Your changes are not live yet.") && (await page.locator("#primary").isEnabled()), `the page says: ${await page.locator("#live").innerText()}`);
  await shoot(page, "app/write-not-live-desk-light.jpg", false);
  await page.goto(`${at}/my-courses.html?state=published`, { waitUntil: "networkidle" });
  say((await page.locator("#rows .row", { hasText: "Responsive layouts" }).locator(".how small").innerText()) === "Has changes that are not live" && (await page.locator("#rows .row h3").first().innerText()) === "Responsive layouts with CSS Grid", "My courses marks it “Has changes that are not live” and lists it first, as the last one changed");
  await page.goto(`${at}/write.html?c=3`, { waitUntil: "networkidle" });
  say((await page.inputValue("#f-description")) === "Layouts for every screen, with less code." && (await page.locator("#primary").isEnabled()), "opened again, the author's copy is there and Save changes can be pressed");
  await page.fill("#f-description", "");
  await page.click("#primary");
  say((await page.locator("#problems h2").innerText()) === "Before these changes can go live" && (await page.locator("#problems li").count()) === 1, "Save changes with the description emptied: it lists the problem and nothing goes live");
  await page.fill("#f-description", "Layouts for every screen, with less code.");
  await page.click("#primary");
  say((await page.locator("#primary").innerText()) .replace("…", "") === "Saving changes", "Save changes: the button says Saving changes…");
  await page.waitForSelector("#answer a");
  const live = await page.evaluate(() => { const store = (window as any).store; return { readers: store.get(3).description, waiting: store.hasChanges(3) }; });
  say(live.readers === "Layouts for every screen, with less code." && !live.waiting && /^Saved\. Readers see your changes now\./.test(await page.locator("#answer").innerText()) && (await page.locator("#primary").isDisabled()), `then: ${(await page.locator("#answer").innerText()).replace(/\n/g, " · ")}; readers get “${live.readers}”`);

  await page.fill("#f-title", "Responsive layouts with Grid");
  await page.click("#unpublish");
  say((await page.locator("dialog.ask h2").innerText()) === "Unpublish this course?" && /The changes you made stay in it\./.test(await page.locator("dialog.ask p").innerText()), `Unpublish asks first: ${await page.locator("dialog.ask p").innerText()}`);
  await page.locator("dialog.ask button", { hasText: "Unpublish" }).click();
  say((await page.locator("#unpublish").innerText()) .replace("…", "") === "Unpublishing", "Unpublish: the button says Unpublishing…");
  await page.waitForFunction(() => document.querySelector("#answer")?.textContent?.startsWith("Unpublished"));
  const off = await page.evaluate(() => { const store = (window as any).store; return { state: store.get(3).state, title: store.get(3).title, catalog: store.published().some((course: any) => course.id === 3) }; });
  say(off.state === "unpublished" && !off.catalog && off.title === "Responsive layouts with Grid" && (await page.locator("#is .state").innerText()) === "Unpublished" && (await page.locator("#primary").innerText()) === "Publish" && (await page.locator("#unpublish").isHidden()), `then: ${(await page.locator("#answer").innerText()).replace(/\n/g, " · ")}; it is off the catalog, keeps the title typed just before, and the button is Publish`);
  await page.click("#primary");
  await page.waitForFunction(() => document.querySelector("#answer")?.textContent?.startsWith("Published"));
  say((await page.evaluate(() => (window as any).store.get(3).state)) === "published", "Publish puts it back on the catalog");
}

/* ---------- 7. A course an admin took off ---------- */
{
  await page.goto(`${at}/write.html?c=4004`, { waitUntil: "networkidle" });
  say((await page.locator("#taken").innerText()) === "An admin took this course off. You can change it, and publish it again after an admin allows it." && (await page.locator("#primary").isHidden()) && (await page.locator("#unpublish").isHidden()) && (await page.locator("#is .state").innerText()) === "Taken off" && (await page.locator("#delete").isVisible()), "a taken-off course: the red banner says why nothing can be published, there is no Publish, Delete course is there");
  say(await page.locator("#do").isHidden(), "with nothing to press and nothing to say, the place for actions is not shown");
  await page.fill("#f-title", "Learn the start of CSS in one hour");
  await saved(page);
  say((await page.locator("#do").isVisible()) && (await page.locator("#saving").innerText()) === "Saved", "after a change it shows “Saved”");
  say((await page.evaluate(() => { const course = (window as any).store.get(4004); return `${course.state}: ${course.title}`; })) === "taken-off: Learn the start of CSS in one hour", "it can still be changed, and stays taken off");
  await shoot(page, "app/write-taken-off-desk-light.jpg", false);
}

/* ---------- 8. People who may not open a course ---------- */
{
  await as(page, "Admin Sari");
  await page.goto(`${at}/write.html?c=3`, { waitUntil: "networkidle" });
  say((await page.locator("#refused h1").innerText()) === "Only its author can change this course" && (await page.locator("#course").isHidden()) && same(await page.locator("#refused a").evaluateAll((all) => all.map((a) => a.getAttribute("href"))), ["my-courses.html", "course.html?c=3"]), `the admin opening Rina's write.html?c=3: “${await page.locator("#refused h1").innerText()}”, with ways to My courses and to read the course`);
  await shoot(page, "app/write-refused-desk-light.jpg", false);
  await page.goto(`${at}/write.html?c=4002`, { waitUntil: "networkidle" });
  say((await page.locator("#refused h1").innerText()) === "There is no course of yours here" && !(await page.locator("#refused").innerText()).includes("Animation"), "another member's draft: the page does not say whose it is or what it is called");
  await page.goto(`${at}/cover.html?c=3`, { waitUntil: "networkidle" });
  say((await page.locator("#refused h1").innerText()) === "Only its author can change this cover" && (await page.locator("#step").isHidden()), "the cover step refuses the same way");
  await page.goto(`${at}/write.html?c=987654`, { waitUntil: "networkidle" });
  say((await page.locator("#refused h1").innerText()) === "There is no course of yours here", "an address with no course: the same page");
  await page.goto(`${at}/my-courses.html`, { waitUntil: "networkidle" });
  say((await page.locator("#first h2").innerText()) === "You have not written a course yet" && (await page.locator("#first a.primary").getAttribute("href")) === "write.html" && (await page.locator("#write").isHidden()) && (await page.locator("#bar").isHidden()) && (await page.locator("a.primary:visible").count()) === 1, "a member with nothing: My courses invites the first course, with the one primary button");
}

/* ---------- 9. The limits ---------- */
{
  await as(page, long);
  await page.goto(`${at}/write.html?c=21`, { waitUntil: "networkidle" });
  const lines = await page.locator(".chapter .full").allInnerTexts();
  say((await page.locator(".lesson").count()) === 100 && (await page.locator('form[data-add="lesson"]').count()) === 0 && lines.length === 2 && lines[0] === "This course has 100 lessons, the most a course can have." && (await page.locator("#add-chapter").count()) === 1, `a course of 100 lessons has no Add lesson; each chapter says “${lines[0]}”`);
  await page.locator(".lesson [data-do=\"delete\"]").first().click();
  await page.locator("dialog.ask button", { hasText: "Delete lesson" }).click();
  say((await page.locator(".lesson").count()) === 99 && (await page.locator('form[data-add="lesson"]').count()) === 2 && (await page.locator(".chapter .full").count()) === 0, "deleting one lesson brings Add lesson back in both chapters");
  const thirty = await page.evaluate(() => {
    const store = (window as any).store;
    const course = store.create("Thirty chapters");
    store.keep(course.id, { ...course, chapters: Array.from({ length: 30 }, (_, n) => ({ id: `${course.id}-${n + 1}`, title: `Chapter ${n + 1}`, lessons: [] })) });
    return course.id;
  });
  await page.goto(`${at}/write.html?c=${thirty}`, { waitUntil: "networkidle" });
  say((await page.locator(".chapter").count()) === 30 && (await page.locator("#add-chapter").count()) === 0 && (await page.locator("#after .full").innerText()) === "This course has 30 chapters, the most a course can have.", `a course of 30 chapters has no Add chapter: “${await page.locator("#after .full").innerText()}”`);
  await as(page, "Many");
  await page.evaluate(() => { for (let n = 1; n <= 50; n++) (window as any).store.create(`Course ${n}`); });
  await page.goto(`${at}/write.html`, { waitUntil: "networkidle" });
  say((await page.locator("#new-form").isHidden()) && (await page.locator("#new-full").innerText()).startsWith("You have 50 courses, which is the most one member can have."), `a member with 50 courses can't start another: “${(await page.locator("#new-full").innerText()).replace(/\n/g, " · ")}”`);
  await page.goto(`${at}/my-courses.html`, { waitUntil: "networkidle" });
  say((await page.locator("#rows .row").count()) === 50 && (await tabsOf(page))[0] === "All 50", "My courses lists all 50");
}

/* ---------- 9b. A course written right to left, and one with code in its title ---------- */
{
  await as(page, "محمد");
  await page.goto(`${at}/write.html?c=9001`, { waitUntil: "networkidle" });
  const laid = await page.evaluate(() => {
    const number = document.querySelector(".chapter-head .n")!.firstChild!;
    const at = (from: number) => { const range = document.createRange(); range.setStart(number, from); range.setEnd(number, from + 1); return range.getBoundingClientRect().left; };
    const left = (selector: string) => Math.round(document.querySelector(selector)!.getBoundingClientRect().left);
    return { digitFirst: at(0) < at(1), title: left("#title"), crumbs: left("#head .crumbs"), numberLeftOfTitle: left(".chapter-head .n") < left(".chapter-head bdi"), field: getComputedStyle(document.querySelector("#f-title")!).direction };
  });
  say(laid.digitFirst && laid.title === laid.crumbs && laid.numberLeftOfTitle, `an Arabic course: the title stands at the left edge with the crumbs (${laid.title} px), and a chapter's number reads “1.” before its title`);
  await as(page, "O'Brien <i>");
  await page.goto(`${at}/write.html?c=24`, { waitUntil: "networkidle" });
  const raw = await page.evaluate(() => ({ title: document.querySelector("#title")!.textContent, tags: document.querySelectorAll("#course b, #course i").length, field: (document.querySelector("#f-title") as HTMLInputElement).value, chapter: document.querySelector(".chapter-head bdi")!.textContent, label: document.querySelector(".chapter-head [data-do=rename]")!.getAttribute("aria-label") }));
  say(raw.title === '100% <b>&"quotes"' && raw.tags === 0 && raw.field === raw.title && raw.chapter!.startsWith("<b>Chapter</b>") && raw.label!.includes("<b>Chapter</b>"), `a title with tags and quotes is shown as typed, nowhere as HTML: ${raw.title} / ${raw.chapter}`);
}

/* ---------- 10. The cover step, in the app ---------- */
{
  await as(page, "Rina");
  const placed = (selector: string) => page.evaluate((selector) => { const img = document.querySelector(selector) as HTMLImageElement | null; if (!img) return null; const [x, y] = img.style.objectPosition.split(" ").map(parseFloat); return { x, y, z: Number(/scale\(([\d.]+)\)/.exec(img.style.transform)?.[1] ?? 1) }; }, selector);
  await page.goto(`${at}/write.html?c=13`, { waitUntil: "networkidle" });
  say((await page.locator("#f-cover .cover.photo img").count()) === 1 && (await page.locator("#f-cover-link").innerText()) === "Change the cover", "About the course shows the cover as it is, a picture, with “Change the cover”");
  await page.click("#f-cover-link");
  await page.waitForURL(/cover\.html\?c=13$/);
  await page.waitForLoadState("networkidle");
  const first = await placed("#photo");
  say(first !== null && first.x === 50 && first.y === 62 && first.z === 1.2 && (await page.locator(".crumbs").innerText()).replace(/\s+/g, " ") === "My courses / Keyboard friendly pages / Cover", `the cover step opens with the course's picture at ${JSON.stringify(first)}; crumbs: ${(await page.locator(".crumbs").innerText()).replace(/\s+/g, " ")}`);
  say(/server change/.test(await page.locator("main .note").innerText()), `the note for the owner: ${await page.locator("main .note").innerText()}`);
  const box = (await page.locator("#frame").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 20, box.y + box.height / 2 - 80, { steps: 8 });
  await page.mouse.up();
  const dragged = (await placed("#photo"))!;
  say(dragged.y > first!.y, `dragging up moves it to ${JSON.stringify(dragged)}`);
  say(same(await placed("#as-card img"), dragged) && same(await placed("#as-row img"), dragged), "the card and the row beside it follow the drag");
  await page.focus("#frame");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  const keyed = (await placed("#photo"))!;
  say(keyed.x === dragged.x - 2 && keyed.y === dragged.y - 2, `Arrow right and down move the picture right and down: ${JSON.stringify(keyed)}; said to a screen reader: ${await page.locator("#where").innerText()}`);
  await page.locator("#zoom").fill("2.4");
  say((await placed("#photo"))!.z === 2.4 && (await placed("#as-card img"))!.z === 2.4, "the zoom slider zooms the picture and the card");
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 100 + 5000, box.y + 100 + 5000, { steps: 4 });
  await page.mouse.up();
  const edge = (await placed("#photo"))!;
  say(edge.x === 0 && edge.y === 0, `dragging far right and down stops at its left top corner: ${JSON.stringify(edge)}`);

  await page.setInputFiles("#file", join(here, "data/photos/git.jpg"));
  await page.waitForFunction(() => (document.querySelector("#photo") as HTMLImageElement).src.startsWith("data:image/jpeg"));
  const fresh = (await placed("#photo"))!;
  const size = await page.evaluate(() => { const img = document.querySelector("#photo") as HTMLImageElement; return [img.naturalWidth, img.naturalHeight]; });
  say(fresh.x === 50 && fresh.y === 50 && fresh.z === 1 && size[0] === 1600 && size[1] === 1000, `a new picture (${size.join(" by ")}) starts in the middle`);
  await page.setInputFiles("#file", join(here, "data/photos.js"));
  say((await page.locator("#problem").innerText()) === "That file is not a picture." && (await placed("#photo"))!.y === 50, `a script file is refused: “${await page.locator("#problem").innerText()}” and the cover stays`);
  await page.setInputFiles("#file", { name: "huge.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(10_000_001) });
  say(/over 10 MB/.test(await page.locator("#problem").innerText()), `a picture of 10,000,001 bytes is refused: “${await page.locator("#problem").innerText()}”`);
  await page.focus("#frame");
  await page.keyboard.press("ArrowUp");
  const up = (await placed("#photo"))!;

  await page.locator("#fail").click();
  await page.click("#save");
  await page.waitForSelector("#saved.bad");
  say(/did not go through/.test(await page.locator("#saved").innerText()) && (await placed("#photo"))!.y === up.y, `saving while the server fails: “${await page.locator("#saved").innerText()}”, and the picture stays as placed`);
  await page.click("#save");
  say((await page.locator("#save").innerText()) .replace("…", "") === "Saving" && (await page.locator("#save").isDisabled()), "while it saves, the button says Saving… and cannot be pressed twice");
  await page.waitForSelector("#saved a");
  say((await page.locator("#saved").innerText()) === "Saved. Back to the course", `then: ${await page.locator("#saved").innerText()}`);
  await shoot(page, "app/write-cover-saved-desk-light.jpg", false);
  await page.click("#saved a");
  await page.waitForURL(/write\.html\?c=13$/);
  await page.waitForLoadState("networkidle");
  const inCourse = await page.evaluate(() => { const img = document.querySelector("#f-cover .cover img") as HTMLImageElement | null; return { data: img?.src.startsWith("data:image/jpeg") ?? false, position: img?.style.objectPosition }; });
  say(inCourse.data && inCourse.position === `50% ${up.y}%`, `Back to the course: its cover is the new picture at ${inCourse.position}`);
  await page.goto(`${at}/catalog.html?author=Rina`, { waitUntil: "networkidle" });
  const inCatalog = await page.evaluate(() => { const card = [...document.querySelectorAll("#shelves .course")].find((el) => el.querySelector("h3")?.textContent === "Keyboard friendly pages"); const img = card?.querySelector(".cover img") as HTMLImageElement | null; return { data: img?.src.startsWith("data:image/jpeg") ?? false, position: img?.style.objectPosition }; });
  say(inCatalog.data && inCatalog.position === `50% ${up.y}%`, `the catalog shows the new picture on Keyboard friendly pages at ${inCatalog.position}`);

  await page.goto(`${at}/cover.html?c=13`, { waitUntil: "networkidle" });
  say((await placed("#photo"))!.y === up.y, "the cover step opens with what was saved");
  await page.click("#remove");
  say((await page.locator("#pairs").isVisible()) && (await page.locator("#default .cover").count()) === 1 && (await page.locator("#photo").isHidden()), "Remove the picture brings the default cover and the four to choose from");
  await page.check('#pair-list input[value="close"]', { force: true });
  say((await page.locator("#as-card .cover.close").count()) === 1 && (await page.locator("#default .cover.close").count()) === 1, "choosing another default changes the cover and the card");
  await page.click("#save");
  await page.waitForSelector("#saved a");
  const pair = await page.evaluate(() => { const store = (window as any).store; return { author: store.working(13).cover, shown: (window as any).covers.of(store.get(13)) }; });
  say(pair.author === "close" && pair.shown.pair === "close" && !pair.shown.picture, `saved: the course's cover is “${pair.author}”, with no picture`);
  await page.goto(`${at}/catalog.html?author=Rina`, { waitUntil: "networkidle" });
  const plain = await page.evaluate(() => [...document.querySelectorAll("#shelves .course")].find((el) => el.querySelector("h3")?.textContent === "Keyboard friendly pages")?.querySelector(".cover")?.className);
  say(plain === "cover close v1", `the catalog shows Keyboard friendly pages with that default cover (${plain})`);
  await page.goto(`${at}/cover.html?c=13`, { waitUntil: "networkidle" });
  await page.click("#reset");
  say((await placed("#photo"))?.z === 1.2 && (await page.locator("#saved").innerText()) === "The first cover is back.", `Put back the first cover: ${await page.locator("#saved").innerText()}`);
  await page.goto(`${at}/cover.html?c=4002`, { waitUntil: "networkidle" });
  say((await page.locator("#default .cover.soft").count()) === 1 && (await page.locator("#drop").isVisible()) && (await page.locator('#pair-list input[value="soft"]').isChecked()), "a course without a picture opens with its default cover, the four to choose from, and “Drop a picture here”");
}
say(errors.length === 0, `page errors: ${errors.length}${errors.length ? " " + errors.join(" | ") : ""}`);
await context.close();

/* ---------- 11. Movement: a course moves from its row to the head of its page ---------- */
{
  const moving = await open("desk", "light", undefined, true);
  const tab = await moving.newPage();
  watch(tab);
  await tab.goto(`${at}/sign-in.html`, { waitUntil: "networkidle" });
  await as(tab, "Rina");
  await tab.goto(`${at}/my-courses.html`, { waitUntil: "networkidle" });
  const name = await tab.locator("#rows .row").nth(1).evaluate((el) => (el as HTMLElement).style.viewTransitionName);
  await tab.locator("#tabs a", { hasText: /^Drafts/ }).click();
  await tab.waitForTimeout(400);
  say((await tab.locator("#rows .row").count()) === 2, "with movement on, a filter still ends with the right rows");
  await tab.locator("#rows .row h3 a", { hasText: "Animation with CSS" }).click();
  await tab.waitForURL(/write\.html\?c=4002$/);
  await tab.waitForLoadState("networkidle");
  const arrived = await tab.evaluate(() => ({ moving: (window as any).arrivedMoving, name: (document.querySelector("#head") as HTMLElement).style.viewTransitionName }));
  say(arrived.moving === true && arrived.name === "m-4002" && name === "m-4002", `opening a course from My courses arrives with movement, and row and head share the name ${arrived.name}`);
  await tab.locator('[data-lesson="40022"] [data-do="up"]').click();
  await tab.waitForTimeout(400);
  say(same((await shown(tab))[0], ["Easing", "Your first transition"]) && (await tab.locator('[data-lesson="40022"]').evaluate((el) => (el as HTMLElement).style.viewTransitionName)) === "l-40022", "with movement on, Move up ends with the right order, each lesson with its own name to move by");
  await moving.close();
}

/* ---------- 12. Every page state, at three widths, in light and dark ---------- */
const allowed = new Set(["0.813rem", "0.938rem", "1.063rem", "1.25rem", "1.5rem", "1.75rem", "2.25rem"]);
type State = { name: string; who: string | null; address: string; then?: (tab: Page) => Promise<unknown>; first?: (tab: Page) => Promise<unknown> };
const states: State[] = [
  { name: "sign-in", who: null, address: "sign-in.html?next=write.html" },
  { name: "sign-in-practice", who: null, address: "sign-in.html", then: (tab) => tab.click("#google") },
  { name: "sign-in-cancelled", who: null, address: "sign-in.html", then: async (tab) => { await tab.click("#google"); await tab.click("#cancel"); } },
  { name: "my-courses", who: "Rina", address: "my-courses.html", first: (tab) => tab.evaluate(() => { const store = (window as any).store; store.keep(3, { ...store.working(3), description: "Layouts for every screen." }); }) },
  { name: "my-courses-taken-off", who: "Rina", address: "my-courses.html?state=taken-off" },
  { name: "my-courses-none-in-tab", who: "Budi", address: "my-courses.html?state=published", first: (tab) => tab.evaluate(() => (window as any).store.create("A first draft")) },
  { name: "my-courses-empty", who: "Sinta", address: "my-courses.html" },
  { name: "my-courses-long", who: long, address: "my-courses.html" },
  { name: "new", who: "Sinta", address: "write.html" },
  { name: "new-problem", who: "Sinta", address: "write.html", then: (tab) => tab.click("#new-go") },
  { name: "course-draft", who: "Rina", address: "write.html?c=4002" },
  { name: "course-problems", who: "Rina", address: "write.html?c=4001", then: (tab) => tab.click("#primary") },
  { name: "course-renaming", who: "Rina", address: "write.html?c=4002", then: (tab) => tab.locator('[data-lesson="40021"] [data-do="rename"]').click() },
  { name: "course-not-live", who: "Rina", address: "write.html?c=3", first: (tab) => tab.evaluate(() => { const store = (window as any).store; store.keep(3, { ...store.working(3), description: "Layouts for every screen." }); }) },
  { name: "course-published-answer", who: "Rina", address: "write.html?c=4003", then: async (tab) => { await tab.click("#primary"); await tab.waitForSelector("#answer a"); } },
  { name: "course-not-saved", who: "Rina", address: "write.html?c=4002", then: async (tab) => { await tab.evaluate(() => (window as any).store.failNext(true)); await tab.fill("#f-title", "Animation"); await tab.waitForSelector("#saving.bad"); } },
  { name: "course-taken-off", who: "Rina", address: "write.html?c=4004" },
  { name: "course-refused", who: "Admin Sari", address: "write.html?c=3" },
  { name: "course-asks", who: "Rina", address: "write.html?c=4002", then: (tab) => tab.click("#delete") },
  { name: "course-100-lessons", who: long, address: "write.html?c=21" },
  { name: "course-japanese", who: "佐藤", address: "write.html?c=23" },
  { name: "course-arabic", who: "محمد", address: "write.html?c=9001" },
  { name: "course-quotes", who: "O'Brien <i>", address: "write.html?c=24" },
  { name: "course-no-lessons", who: "Maya", address: "write.html?c=26" },
  { name: "cover-picture", who: "Rina", address: "cover.html?c=3" },
  { name: "cover-default", who: "Rina", address: "cover.html?c=4002" },
  { name: "cover-long", who: long, address: "cover.html?c=21" },
];
for (const width of Object.keys(widths) as Width[]) {
  for (const mode of ["light", "dark"] as Mode[]) {
    const window = await open(width, mode);
    await window.addInitScript((mode) => localStorage.setItem("proto-mode", mode), mode);
    const tab = await window.newPage();
    watch(tab);
    await tab.goto(`${at}/sign-in.html`, { waitUntil: "networkidle" });
    for (const state of states) {
      await tab.evaluate(() => (window as any).store.reset());
      await as(tab, state.who);
      if (state.first) await state.first(tab);
      await tab.goto(`${at}/${state.address}`, { waitUntil: "networkidle" });
      if (state.then) await state.then(tab);
      await tab.waitForTimeout(150);
      if (mode === "light" || width === "wide") await shoot(tab, `app/write-${state.name}-${width}-${mode}.jpg`, width === "phone" && !/asks|practice/.test(state.name));
      const got = await soundness(tab);
      const odd = got.sizes.filter((size) => !allowed.has(size));
      const bad = [got.tooWide > 0 && `${got.tooWide}px too wide`, got.low.length && `low contrast: ${got.low.slice(0, 5).join(", ")}`, got.cut.length && `cut letters: ${got.cut.slice(0, 4).join(", ")}`, got.small.length && `small targets: ${got.small.slice(0, 5).join(", ")}`, odd.length && `text sizes outside the six: ${odd.join(", ")}`].filter(Boolean);
      say(bad.length === 0, `${state.name}, ${width} ${mode}: ${bad.length ? bad.join("; ") : "sound"}`);
    }
    await window.close();
  }
}
say(errors.length === 0, `page errors in all of it: ${errors.length}${errors.length ? " " + [...new Set(errors)].slice(0, 6).join(" | ") : ""}`);
await close();
console.log(`${steps} steps. ${wrong ? `${wrong} not as expected` : "all as expected"}`);
