/**
 * Uses the admin page and the small pages the way a person would and says what happened: as Admin Sari it searches,
 * orders, takes a course off (the question, the busy button, the move, the answer, the catalog, what its author sees),
 * lets a send fail, allows again, renames, hides, shows and adds topics and looks at the catalog afterwards, shows more,
 * and loads the page with 331 courses. Then a member who is no admin, nobody signed in, the three kinds of
 * not-found.html and the privacy page, whose sentences it compares with today's page.
 * Every state is checked at three widths in light and dark, with pictures in shots/app/.
 * `bun docs/prototype/tools/try-admin.ts` ends with "all as expected" or a count.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { close, docs, here, open, shoot, soundness, widths, type Mode, type Width } from "./lib";

const at = `${docs}/prototype/app`;
let wrong = 0;
let steps = 0;
const say = (ok: boolean, what: string) => { steps++; if (!ok) wrong++; console.log(`${ok ? "ok  " : "WRONG"} ${what}`); };
const errors: string[] = [];
const watch = (page: Page) => {
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => !request.url().startsWith(docs) && !/^(data|blob):/.test(request.url()) && errors.push(`asked the internet for ${request.url()}`));
};
/** Signs in the way every page of the prototype does: through the store, in the page. */
async function as(page: Page, name: string | null, to = "admin.html") {
  if (!(await page.evaluate(() => Boolean((window as any).store)).catch(() => false))) await page.goto(`${at}/catalog.html`, { waitUntil: "networkidle" });
  await page.evaluate((name) => (name ? (window as any).store.signIn(name) : (window as any).store.signOut()), name);
  await page.goto(`${at}/${to}`, { waitUntil: "networkidle" });
}
const text = (page: Page, selector: string) => page.locator(selector).innerText();
const titles = (page: Page, list: "published" | "off") => page.$$eval(`#${list}-list > li .name`, (all) => all.map((each) => each.textContent ?? ""));
const store = <T>(page: Page, work: string) => page.evaluate(`(() => { const store = window.store; return ${work}; })()`) as Promise<T>;
const answered = (page: Page) => page.waitForFunction(() => (document.querySelector("#answer")?.textContent ?? "") !== "" && !document.querySelector("button.busy"));
const published = (page: Page) => store<{ id: number; title: string; author: string; topic: string }[]>(page, `store.all().filter((c) => c.state === "published").sort((a, b) => b.published - a.published || b.id - a.id).map(({ id, title, author, topic }) => ({ id, title, author, topic }))`);

// ---------- As Admin Sari, at 1280 px ----------
const context = await open("desk", "light");
const page = await context.newPage();
watch(page);

await as(page, null);
say(/sign-in\.html\?next=admin\.html$/.test(page.url()), `nobody signed in: admin.html sends to ${page.url().split("/").pop()}`);

await as(page, "Admin Sari");
const first = await published(page);
say((await titles(page, "published")).length === 12 && (await text(page, "#published-count")) === String(first.length) && (await text(page, "#published-more")).includes(`12 of ${first.length} shown`), `opens with the first 12 of ${first.length} published courses and says so: “${(await text(page, "#published-more")).replace(/\s+/g, " ")}”`);
say(JSON.stringify(await titles(page, "published")) === JSON.stringify(first.slice(0, 12).map((course) => course.title)), `newest first: ${(await titles(page, "published")).slice(0, 3).join(", ")}, …`);
const row = await page.locator('#published-list li[data-id="3"]').evaluate((li) => ({ thumb: Boolean(li.querySelector(".mark")), link: li.querySelector(".name a")?.getAttribute("href"), words: (li as HTMLElement).innerText.replace(/\s+/g, " "), buttons: [...li.querySelectorAll("button")].map((b) => b.textContent) }));
say(row.thumb && row.link === "course.html?c=3" && /Rina/.test(row.words) && /Frontend/.test(row.words) && /published \d+ days ago/.test(row.words) && row.buttons.join() === "Take off", `a row has its cover, a link to read it (${row.link}), and: “${row.words}”`);
say(JSON.stringify(await titles(page, "off")) === JSON.stringify(["Learn all of CSS in one hour", "Win every argument online", "Get rich with spreadsheets"]) && /Rina · taken off 6 days ago/.test(await text(page, "#off-list")), `taken off, last first: ${(await titles(page, "off")).join(", ")}`);
say((await page.locator("#off-list a").count()) === 0, "a course that was taken off is no link: an admin can't read it");

// Search, in title and author, in both lists.
await page.fill("#q", "rina");
await page.waitForFunction(() => document.querySelector("#published-count")?.textContent?.includes(" of "));
const rina = first.filter((course) => /rina/i.test(`${course.title} ${course.author}`));
say((await text(page, "#published-count")) === `${rina.length} of ${first.length}` && (await titles(page, "published")).length === rina.length && (await text(page, "#off-count")) === "1 of 3" && page.url().endsWith("admin.html?q=rina"), `searching “rina”: ${await text(page, "#published-count")} published, ${await text(page, "#off-count")} taken off, address ${page.url().split("/").pop()}`);
await page.fill("#q", "figma");
await page.waitForFunction(() => document.querySelector("#published-count")?.textContent?.startsWith("1 of"));
say((await titles(page, "published")).join() === "Figma auto layout" && (await text(page, "#off-more")) === "No course that was taken off matches “figma”.", `searching a title, “figma”: ${(await titles(page, "published")).join()}; the other list says “${await text(page, "#off-more")}”`);
await page.fill("#q", "محمد");
await page.waitForFunction(() => document.querySelector("#published-list li[data-id='9001']") && document.querySelectorAll("#published-list li").length === 1);
say(true, "searching an Arabic author's name finds the Arabic course");
await page.fill("#q", "zzzz");
await page.waitForSelector("#published-more [data-clear]");
say((await text(page, "#published-more .empty p")) === "No published course matches “zzzz”." && (await text(page, "#published-count")) === `0 of ${first.length}`, `nothing found: “${await text(page, "#published-more .empty p")}” with Clear search`);
await shoot(page, "app/admin-nothing-desk-light.jpg", false);
await page.click("[data-clear]");
say((await titles(page, "published")).length === 12 && (await page.inputValue("#q")) === "" && page.url().endsWith("admin.html") && (await page.evaluate(() => document.activeElement?.id)) === "q", "Clear search brings all back and leaves the cursor in the search box");

// Order.
await page.selectOption("#order", "title");
// The browser's own alphabet decides, so the expected order is worked out in the page too.
const byTitle = await store<string[]>(page, `store.all().filter((c) => c.state === "published").map((c) => c.title).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }))`);
say(JSON.stringify(await titles(page, "published")) === JSON.stringify(byTitle.slice(0, 12)) && page.url().endsWith("?sort=title"), `Title, A to Z: ${(await titles(page, "published")).slice(0, 3).join(", ")}, …`);
await page.selectOption("#order", "author");
const authors = await page.$$eval("#published-list > li .who", (all) => all.map((each) => each.textContent ?? ""));
const inOrder = await page.evaluate((authors) => JSON.stringify(authors) === JSON.stringify([...authors].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }))), authors);
say(inOrder && authors.length === 12 && new Set(authors).size > 1 && page.url().endsWith("?sort=author"), `Author, A to Z: ${[...new Set(authors)].join(", ")}`);
await page.fill("#q", "dewi");
await page.waitForFunction(() => document.querySelector("#published-count")?.textContent?.includes(" of "));
await page.reload({ waitUntil: "networkidle" });
say((await page.inputValue("#q")) === "dewi" && (await page.inputValue("#order")) === "author" && (await text(page, "#published-count")).startsWith(`${first.filter((course) => course.author === "Dewi").length} of`), `a reload keeps the search and the order (${page.url().split("/").pop()})`);
await page.fill("#q", "");
await page.selectOption("#order", "newest");
await page.waitForFunction(() => document.querySelectorAll("#published-list li").length === 12);

// Show more.
say((await text(page, "#published-more button")) === `Show ${first.length - 12} more`, `the button says how many come: “${await text(page, "#published-more button")}”`);
await page.click("#published-more button");
const focused = await page.evaluate(() => document.activeElement?.closest("li")?.getAttribute("data-id"));
say((await titles(page, "published")).length === first.length && (await page.locator("#published-more button").count()) === 0 && focused === String(first[12]!.id), `Show more shows all ${first.length}, the button leaves, and the cursor is on the first new course (${first[12]!.title})`);
const odd = await page.locator('#published-list li[data-id="24"]').evaluate((li) => ({ tags: li.querySelectorAll("b, i").length, title: li.querySelector(".name")?.textContent, who: li.querySelector(".who")?.textContent }));
const written = await store<{ title: string; author: string }>(page, "({ title: store.get(24).title, author: store.get(24).author })");
say(odd.tags === 0 && odd.title === written.title && odd.who === written.author && /<b>/.test(written.title), `a title and an author with tags are shown as text: ${odd.title} by ${odd.who}`);
const long = await page.locator('#published-list li[data-id="21"] .name').evaluate((name) => ({ lines: Math.round(name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight)), wide: name.scrollWidth > name.clientWidth + 1 }));
say(long.lines === 2 && !long.wide, "the 193-letter title takes two lines and stays in its row");
await shoot(page, "app/admin-all-desk-light.jpg", true);
await page.reload({ waitUntil: "networkidle" });

// Take a course off: the question, the busy button, the move, the answer.
const take = (id: number) => page.locator(`#published-list li[data-id="${id}"] [data-take]`);
await take(3).click();
const asks = await page.locator("dialog.ask").evaluate((dialog) => ({ title: dialog.querySelector("h2")?.textContent, text: dialog.querySelector("p")?.textContent, buttons: [...dialog.querySelectorAll("button")].map((b) => b.textContent), on: document.activeElement?.textContent }));
say(asks.title === "Take “Responsive layouts with CSS Grid” off the catalog?" && asks.text === "Readers can't open it from now on. Its author can publish it again only after an admin allows it." && asks.buttons.join() === "Cancel,Take off" && asks.on === "Cancel", `the question: “${asks.title}” “${asks.text}” [${asks.buttons.join("] [")}], the cursor on ${asks.on}`);
await shoot(page, "app/admin-ask-desk-light.jpg", false);
await page.keyboard.press("Escape");
say((await page.locator("dialog.ask").count()) === 0 && (await store<string>(page, "store.get(3).state")) === "published" && (await text(page, "#answer").catch(() => "")) === "" && (await page.evaluate(() => document.activeElement?.textContent)) === "Take off", "Escape leaves the question, nothing is sent, and the cursor is back on Take off");
await take(3).focus();
await page.keyboard.press("Enter");
await page.locator('dialog.ask button[value="yes"]').click();
say((await take(3).innerText()) .replace("…", "") === "Taking off" && (await take(3).isDisabled()), "with the keyboard too; while it sends, the button says Taking off… and can't be pressed twice");
await shoot(page, "app/admin-taking-off-desk-light.jpg", false);
await answered(page);
const after = { off: await titles(page, "off"), on: await titles(page, "published"), answer: await text(page, "#answer"), count: await text(page, "#published-count"), focus: await page.evaluate(() => document.activeElement?.id) };
say(after.off[0] === "Responsive layouts with CSS Grid" && !after.on.includes("Responsive layouts with CSS Grid") && after.count === String(first.length - 1) && (await text(page, "#off-count")) === "4", `the course is first under Taken off by an admin (${after.off.length} there, ${after.count} published)`);
say(after.answer.replace(/\s+/g, " ") === "“Responsive layouts with CSS Grid” is off the catalog. Rina can publish it again only after you allow it. Allow again" && after.focus === "said", `the answer, where the cursor now is: “${after.answer.replace(/\s+/g, " ")}”`);
await shoot(page, "app/admin-taken-off-desk-light.jpg", false);
const rinaSees = await store<{ state: string; publish: string }>(page, `(() => { store.signIn("Rina"); const mine = store.mine().find((c) => c.id === 3); let publish = "published"; try { store.publish(3); } catch (error) { publish = error.message; } store.signIn("Admin Sari"); return { state: mine.state, publish }; })()`);
say(rinaSees.state === "taken-off" && rinaSees.publish === "taken-off", `its author Rina has it as “${rinaSees.state}” in store.mine(), and publishing it is refused (${rinaSees.publish})`);
await page.goto(`${at}/catalog.html?q=Responsive+layouts`, { waitUntil: "networkidle" });
say((await page.locator("#shelves .course, #shelves .row").count()) === 0 && (await store<boolean>(page, "store.published().every((c) => c.id !== 3)")), `the catalog no longer has it: “${(await text(page, "#nothing")).split("\n")[0]}”`);
await page.goBack({ waitUntil: "networkidle" });
say(page.url().endsWith("admin.html") && (await titles(page, "off"))[0] === "Responsive layouts with CSS Grid", "Back from the catalog: the admin page shows it as taken off");

// A send that fails: the row stays, the page says so, and Try again works.
await page.click("#fail");
say((await text(page, "#fail")) === "The next save will fail", "the footer says the next save will fail");
await take(4).click();
await page.locator('dialog.ask button[value="yes"]').click();
await answered(page);
const failed = await text(page, "#answer");
say(failed.replace(/\s+/g, " ") === "“Figma auto layout” is still on the catalog. That did not go through. Check your connection and try again. Try again" && (await page.locator("#answer.bad").count()) === 1 && (await titles(page, "published")).includes("Figma auto layout") && (await store<string>(page, "store.get(4).state")) === "published", `a send that fails: the row stays and the page says “${failed.replace(/\s+/g, " ")}”`);
await shoot(page, "app/admin-failed-desk-light.jpg", false);
await page.click("#answer button");
say((await text(page, "#answer button")) .replace("…", "") === "Taking off", "Try again sends it without asking a second time");
await page.waitForFunction(() => document.querySelector("#answer")?.textContent?.includes("is off the catalog"));
say((await titles(page, "off"))[0] === "Figma auto layout" && (await store<string>(page, "store.get(4).state")) === "taken-off", "and then it is taken off");

// Allow again: from the answer (the undo) and from the list.
await page.click("#answer button");
say((await text(page, "#answer button")) .replace("…", "") === "Allowing", "Allow again in the answer says Allowing… while it sends");
await page.waitForFunction(() => document.querySelector("#answer")?.textContent?.includes("It is not back"));
const allowed = await text(page, "#answer");
say(allowed === "Sekar can publish “Figma auto layout” again. It is not back on the catalog until they do." && !(await titles(page, "off")).includes("Figma auto layout") && !(await titles(page, "published")).includes("Figma auto layout") && (await store<string>(page, "store.get(4).state")) === "unpublished", `then it is in neither list, and: “${allowed}”`);
const sekar = await store<string>(page, `(() => { store.signIn("Sekar"); const state = store.publish(4).state; store.signIn("Admin Sari"); return state; })()`);
say(sekar === "published", "its author Sekar can publish it again");
await page.locator('#off-list li[data-id="4005"] [data-allow]').click();
say((await page.locator('#off-list li[data-id="4005"] [data-allow]').innerText()) .replace("…", "") === "Allowing", "Allow again in the list says Allowing…");
await page.waitForFunction(() => !document.querySelector('#off-list li[data-id="4005"]'));
say((await text(page, "#answer")) === "Dimas can publish “Win every argument online” again. It is not back on the catalog until they do." && (await text(page, "#off-count")) === "3", `the course leaves the list: “${await text(page, "#answer")}”`);
await shoot(page, "app/admin-allowed-desk-light.jpg", false);
await page.click("#fail");
await page.locator('#off-list li[data-id="4006"] [data-allow]').click();
await answered(page);
say(/^“Get rich with spreadsheets” is still taken off\. That did not go through\./.test(await text(page, "#answer")) && (await titles(page, "off")).includes("Get rich with spreadsheets"), `a failed Allow again: the row stays, “${(await text(page, "#answer")).replace(/\s+/g, " ")}”`);

// Topics.
const topicRow = (name: string) => page.locator(`#topic-list li[data-topic="${name}"]`);
const topicNames = () => page.$$eval("#topic-list > li", (all) => all.map((li) => `${li.getAttribute("data-topic")}${li.querySelector(".state") ? " (hidden)" : ""}`));
const counts = await page.$$eval("#topic-list > li", (all) => all.map((li) => `${li.getAttribute("data-topic")}: ${li.querySelector(".meta")?.textContent}`));
const expected = await store<string[]>(page, `store.topics().map((t) => { const n = store.all().filter((c) => c.state === "published" && c.topic === t.name).length; return t.name + ": " + n + " published course" + (n === 1 ? "" : "s"); })`);
say(JSON.stringify(counts) === JSON.stringify(expected) && counts.length === 8, `topics with their published courses: ${counts.join("; ")}`);
await topicRow("Frontend").locator("[data-rename]").click();
say((await page.evaluate(() => { const at = document.activeElement as HTMLInputElement; return at.id === "rename-field" && at.value === "Frontend" && at.selectionEnd === 8; })), "Rename opens a field in the row, with the name selected");
await page.fill("#rename-field", "backend");
await page.keyboard.press("Enter");
say((await text(page, '.rename button[type="submit"]')) .replace("…", "") === "Saving", "Enter saves: the button says Saving…");
await page.waitForFunction(() => document.querySelector("#rename-problem")?.textContent);
say((await text(page, "#rename-problem")) === "There is already a topic with that name." && (await page.getAttribute("#rename-field", "aria-invalid")) === "true" && (await page.inputValue("#rename-field")) === "backend", `a name that exists is refused under the field: “${await text(page, "#rename-problem")}”`);
await shoot(page, "app/admin-rename-refused-desk-light.jpg", false);
await page.fill("#rename-field", "   ");
await page.keyboard.press("Enter");
say((await text(page, "#rename-problem")) === "Give the topic a name.", `no name: “${await text(page, "#rename-problem")}”`);
await page.keyboard.press("Escape");
say((await page.locator("#rename-field").count()) === 0 && (await topicNames()).includes("Frontend") && (await page.evaluate(() => document.activeElement?.textContent)) === "Rename Frontend", "Escape leaves the field, the name stays, the cursor is back on Rename");
await topicRow("Frontend").locator("[data-rename]").click();
await page.click("#fail");
await page.fill("#rename-field", "Web pages");
await page.keyboard.press("Enter");
await page.waitForFunction(() => document.querySelector("#rename-problem")?.textContent);
say((await text(page, "#rename-problem")) === "That did not go through. Check your connection and try again." && (await page.inputValue("#rename-field")) === "Web pages", "a rename that fails keeps the field and what was typed, and says it did not go through");
await page.keyboard.press("Enter");
await page.waitForFunction(() => document.querySelector("#answer")?.textContent?.includes("is now called"));
say((await topicNames())[0] === "Web pages" && (await store<string>(page, "store.get(13).topic")) === "Web pages" && (await text(page, "#answer")) === "Frontend is now called Web pages. Its courses keep the topic, under the new name.", `Enter again saves it: “${await text(page, "#answer")}”`);
await topicRow("Design").locator("[data-hide]").click();
say((await topicRow("Design").locator("[data-hide]").innerText()) .replace("…", "") === "Hiding", "Hide says Hiding… while it sends");
await page.waitForFunction(() => document.querySelector("#answer")?.textContent === "Design is hidden.");
say((await topicNames()).includes("Design (hidden)") && (await topicRow("Design").locator("[data-hide]").innerText()).startsWith("Show") && (await store<number>(page, `store.all().filter((c) => c.topic === "Design" && c.state === "published").length`)) > 0, "Design is marked Hidden, its button is Show, and its courses are still published");
await topicRow("Data").locator("[data-hide]").click();
await page.waitForFunction(() => document.querySelector("#answer")?.textContent === "Data is shown again.");
say((await topicNames()).includes("Data"), "Show on the hidden topic Data: “Data is shown again.”");
await page.click("#add-button");
say((await text(page, "#add-problem")) === "Give the topic a name." && (await page.evaluate(() => document.activeElement?.id)) === "new-topic", `Add topic without a name: “${await text(page, "#add-problem")}”`);
await page.fill("#new-topic", "Security");
await page.keyboard.press("Enter");
say((await text(page, "#add-button")) .replace("…", "") === "Adding", "Add topic says Adding… while it sends");
await page.waitForFunction(() => document.querySelector("#answer")?.textContent?.includes("is a topic now"));
const names = await topicNames();
say(names.at(-2) === "Security" && names.at(-1) === "Other" && (await page.inputValue("#new-topic")) === "" && (await text(page, "#topics-count")) === "9", `Security is added before Other: ${names.join(", ")}`);
await page.fill("#new-topic", "security");
await page.keyboard.press("Enter");
await page.waitForFunction(() => document.querySelector("#add-problem")?.textContent);
say((await text(page, "#add-problem")) === "There is already a topic with that name.", `adding it twice: “${await text(page, "#add-problem")}”`);
await shoot(page, "app/admin-topics-desk-light.jpg", true);

// What the catalog makes of it.
await page.goto(`${at}/catalog.html`, { waitUntil: "networkidle" });
const tabs = await page.$$eval("#tabs a", (all) => all.map((a) => a.firstChild?.textContent ?? ""));
const total = Number(await page.locator("#tabs a small").first().innerText());
say(tabs.includes("Web pages") && !tabs.includes("Frontend") && tabs.includes("Security") && tabs.includes("Data") && !tabs.includes("Design") && total === (await published(page)).length, `the catalog's topics: ${tabs.join(", ")} (renamed, added and shown are there, the hidden one is not, all ${total} courses still count)`);
await page.goto(`${at}/catalog.html?topic=Web+pages`, { waitUntil: "networkidle" });
say((await page.locator("#shelves .course, #shelves .row").count()) === (await store<number>(page, `store.published().filter((c) => c.topic === "Web pages").length`)), "the renamed topic holds its courses in the catalog");
await shoot(page, "app/admin-catalog-after-desk-light.jpg", false);

// The only topic that is shown can't be hidden.
await page.evaluate(() => { const store = (window as any).store; for (const topic of store.topics().slice(1)) store.setHidden(topic.name, true); });
await page.goto(`${at}/admin.html`, { waitUntil: "networkidle" });
await topicRow("Web pages").locator("[data-hide]").click();
await answered(page);
say((await text(page, "#answer")) === "Web pages is still shown. This is the only topic that is shown. Show or add another one first, or nobody could write a course." && (await store<string[]>(page, "store.visibleTopics()")).join() === "Web pages", `the last shown topic: “${await text(page, "#answer")}”`);
await context.close();

// ---------- Hundreds of courses ----------
{
  const context = await open("desk", "light");
  const page = await context.newPage();
  watch(page);
  await context.addInitScript(() => {
    if (localStorage.getItem("proto-app")) return;
    const courses: Record<number, unknown> = {};
    const now = Date.now();
    for (let n = 1; n <= 300; n++) courses[6000 + n] = { id: 6000 + n, title: `Course number ${n} of many`, description: "One of many.", topic: "Other", level: "Beginner", author: `Member ${n % 40}`, cover: "indigo", state: "published", published: now - n * 3_600_000, changed: now, chapters: [{ id: `${6000 + n}-1`, title: "One", lessons: [{ id: n, title: "Start", html: "<p>Text.</p>" }] }] };
    localStorage.setItem("proto-app", JSON.stringify({ me: { name: "Admin Sari", admin: true }, courses }));
  });
  await page.goto(`${at}/admin.html`, { waitUntil: "networkidle" });
  say((await text(page, "#published-count")) === "331" && (await titles(page, "published")).length === 12 && (await text(page, "#published-more button")) === "Show 24 more", `with 331 published courses: 12 shown, then “${await text(page, "#published-more button")}” (${(await text(page, "#published-more .meta"))})`);
  await page.click("#published-more button");
  say((await titles(page, "published")).length === 36 && (await text(page, "#published-more .meta")) === "36 of 331 shown", "Show more adds 24");
  const took = await page.evaluate(async () => { const box = document.querySelector("#q") as HTMLInputElement; const from = performance.now(); box.value = "number 27"; box.dispatchEvent(new Event("input", { bubbles: true })); await new Promise((done) => setTimeout(done, 160)); const before = performance.now(); (document.querySelector("#find") as HTMLFormElement).requestSubmit(); return { all: performance.now() - from, draw: performance.now() - before }; });
  const fit = await store<number>(page, `store.all().filter((c) => c.state === "published" && ["number", "27"].every((word) => (c.title + " " + c.author).toLowerCase().includes(word))).length`);
  say((await text(page, "#published-count")) === `${fit} of 331` && fit > 0 && took.draw < 100, `searching “number 27” leaves ${await text(page, "#published-count")}, drawn in ${took.draw.toFixed(1)} ms`);
  await page.fill("#q", "");
  await page.waitForFunction(() => document.querySelector("#published-count")?.textContent === "331");
  for (let n = 0; n < 4; n++) await page.click("#published-more button");
  const many = await page.evaluate(() => ({ rows: document.querySelectorAll("#published-list li").length, named: document.querySelectorAll('#published-list li[style*="view-transition-name"]').length }));
  say(many.rows === 108 && many.named === 0, `past 100 rows on screen (${many.rows}) the rows stop moving one by one, so the page stays quick`);
  const got = await soundness(page);
  say(got.tooWide <= 0 && !got.low.length && !got.cut.length && !got.small.length, `331 courses, 108 shown: sound`);
  await shoot(page, "app/admin-hundreds-desk-light.jpg", false);
  await context.close();
}

// ---------- With movement allowed ----------
{
  const context = await open("desk", "light", undefined, true);
  const page = await context.newPage();
  watch(page);
  await as(page, "Admin Sari");
  await page.evaluate(() => { const real = document.startViewTransition.bind(document); (window as any).moved = 0; document.startViewTransition = ((work: any) => { (window as any).moved++; return real(work); }) as any; });
  const name = await page.locator('#published-list li[data-id="5"]').evaluate((li) => getComputedStyle(li).viewTransitionName);
  await page.locator('#published-list li[data-id="5"] [data-take]').click();
  await page.locator('dialog.ask button[value="yes"]').click();
  await answered(page);
  const moved = await page.evaluate(() => ({ times: (window as any).moved, name: getComputedStyle(document.querySelector('#off-list li[data-id="5"]')!).viewTransitionName }));
  say(moved.times === 1 && name === "c-5" && moved.name === "c-5", `taking off moves the row to the other list (one view transition, the row is “${moved.name}” in both lists)`);
  await page.waitForTimeout(300);
  await page.locator('#site-header .site-nav a[href="catalog.html"]').click();
  await page.waitForURL(/catalog\.html$/);
  await page.waitForLoadState("networkidle");
  say((await page.evaluate(() => (window as any).arrivedMoving)) === true, "a link from admin.html to the catalog arrives with movement (window.arrivedMoving === true)");
  await page.goto(`${at}/admin.html`, { waitUntil: "networkidle" });
  const there = (await page.request.get(`${at}/course.html`)).ok();
  if (there) {
    await page.locator('#published-list li[data-id="39"] .name a').click();
    await page.waitForURL(/course\.html\?c=39$/);
    await page.waitForLoadState("networkidle");
    say((await page.evaluate(() => (window as any).arrivedMoving)) === true, "a course's title leads to its page, with movement");
  } else console.log("     course.html is not there yet: the link from a title to it was not followed");
  await context.close();
  const calm = await open("desk", "light");
  const still = await calm.newPage();
  await as(still, "Admin Sari");
  await still.evaluate(() => { (window as any).moved = 0; const real = document.startViewTransition.bind(document); document.startViewTransition = ((work: any) => { (window as any).moved++; return real(work); }) as any; });
  await still.locator('#published-list li[data-id="5"] [data-take]').click();
  await still.locator('dialog.ask button[value="yes"]').click();
  await answered(still);
  say((await still.evaluate(() => (window as any).moved)) === 0 && (await titles(still, "off"))[0] === "REST APIs with Express", "with less movement asked for, the row changes list without moving");
  await calm.close();
}

// ---------- A member who is no admin, and the three kinds of not-found.html ----------
{
  const context = await open("desk", "light");
  const page = await context.newPage();
  watch(page);
  await as(page, "Rina");
  const refused = await page.evaluate(() => ({ title: document.querySelector("h1")?.textContent, links: [...document.querySelectorAll("main a")].map((a) => `${a.textContent} → ${a.getAttribute("href")}`), tab: document.title, lists: document.querySelector("#admin") === null || (document.querySelector("#admin") as HTMLElement).hidden, nav: [...document.querySelectorAll(".site-nav a")].map((a) => a.textContent).join() }));
  say(refused.title === "This page is for admins" && refused.links.join("; ") === "Go to the catalog → catalog.html; My courses → my-courses.html" && refused.tab === "Only admins · Patria Learn" && refused.lists && refused.nav === "Catalog,My courses", `Rina on admin.html: “${refused.title}”, ${refused.links.join("; ")}, and no list of courses`);

  await page.goto(`${at}/catalog.html`, { waitUntil: "networkidle" });
  await page.goto(`${at}/not-found.html`, { waitUntil: "networkidle" });
  const missing = await page.evaluate(() => ({ title: document.querySelector("h1")?.textContent, text: document.querySelector(".stop p")?.textContent, ways: [...document.querySelectorAll(".ways > *")].map((el) => el.textContent).join(), tab: document.title, kind: document.querySelector(".stop")?.className }));
  say(missing.title === "This page doesn't exist" && missing.text === "The link may be wrong, or the page was taken down." && missing.ways === "Go to the catalog,Back" && missing.tab === "Page not found · Patria Learn", `not-found.html: “${missing.title}” “${missing.text}” [${missing.ways}]`);
  await page.click("[data-back]");
  await page.waitForURL(/catalog\.html$/);
  say(true, "Back goes to the page before");
  await page.goForward({ waitUntil: "networkidle" });
  await page.locator(".ways a").click();
  await page.waitForURL(/catalog\.html$/);
  say(true, "Go to the catalog goes to the catalog");

  await page.goto(`${at}/not-found.html?kind=error`, { waitUntil: "networkidle" });
  const failed = await page.evaluate(() => ({ title: document.querySelector("h1")?.textContent, text: document.querySelector(".stop p")?.textContent, ways: [...document.querySelectorAll(".ways > *")].map((el) => el.textContent).join(), tab: document.title }));
  say(failed.title === "This page didn't load" && failed.text === "Something went wrong on our side. Try again now, or come back in a few minutes." && failed.ways === "Try again,Go to the catalog" && failed.tab === "This page didn't load · Patria Learn", `?kind=error: “${failed.title}” “${failed.text}” [${failed.ways}]`);
  await page.evaluate(() => { (window as any).sameVisit = true; });
  await page.click("[data-again]");
  say((await text(page, "[data-again]")) .replace("…", "") === "Trying again" && (await page.locator("[data-again]").isDisabled()), "Try again says Trying again…");
  await page.waitForFunction(() => !(window as any).sameVisit && document.querySelector("h1"));
  say((await text(page, "h1")) === "This page didn't load", "and asks for the page again");

  await page.goto(`${at}/not-found.html?kind=refused`, { waitUntil: "networkidle" });
  say((await text(page, "h1")) === "This page is for admins" && (await page.locator(".ways a").allInnerTexts()).join() === "Go to the catalog,My courses", "?kind=refused: the same refusal as on admin.html");
  await as(page, null, "not-found.html?kind=refused");
  say((await page.locator(".ways a").allInnerTexts()).join() === "Go to the catalog", "signed out it offers only the catalog");
  const kinds: string[] = [];
  for (const kind of ["", "?kind=error", "?kind=refused", "?kind=nonsense"]) {
    await page.goto(`${at}/not-found.html${kind}`, { waitUntil: "networkidle" });
    kinds.push(await page.evaluate(() => `${document.querySelector(".stop")?.className}: ${getComputedStyle(document.querySelector(".sign")!).backgroundColor}`));
  }
  say(new Set(kinds.slice(0, 3)).size === 3 && kinds[3] === kinds[0], `the three kinds differ in drawing and color (${kinds.slice(0, 3).join("; ")}); an unknown kind is “not found”`);

  // Privacy: every sentence of today's page is on it, and the two new ones carry a note.
  await page.goto(`${at}/privacy.html`, { waitUntil: "networkidle" });
  const source = readFileSync(join(here, "../../packages/web/src/app/privacy/page.tsx"), "utf8");
  const clean = (words: string) => words.replace(/\{siteName\}/g, "Patria Learn").replace(/\s+/g, " ").trim();
  const sentences = [
    ...[...source.matchAll(/<Section title="([^"]+)"/g)].map((found) => found[1]!),
    ...[...source.matchAll(/<Text>([\s\S]*?)<\/Text>/g)].map((found) => found[1]!).filter((words) => !words.includes("<TextLink")).map(clean),
    ...[...source.matchAll(/^\s*"(.+)",\s*$/gm)].map((found) => found[1]!),
    "Privacy",
    "What Patria Learn keeps about you, why, and how to have it deleted.",
  ];
  const onPage = (await page.locator("main").innerText()).replace(/\s+/g, " ");
  const missed = sentences.filter((sentence) => !onPage.includes(sentence));
  say(sentences.length >= 44 && missed.length === 0, `privacy: ${sentences.length - missed.length} of ${sentences.length} headings and statements of today's page are on it word for word${missed.length ? `; missing: ${missed.join(" | ")}` : ""}`);
  const fresh = await page.$$eval(".facts li:has(.note)", (all) => all.map((li) => (li.firstChild?.textContent ?? "").trim()));
  say(fresh.length === 2 && /last lesson you read/.test(fresh[0]!) && /covers or rows/.test(fresh[1]!) && (await page.locator(".facts section").count()) === 10, `the two new things the browser remembers each carry a note: “${fresh.join("” “")}”`);
  await page.click("#notes");
  say((await page.locator(".note").first().isHidden()), "Hide the notes hides them");
  await page.click("#notes");
  await page.locator('.sections a[href="#how-long"]').click();
  say(page.url().endsWith("privacy.html#how-long") && (await page.locator("#how-long").evaluate((el) => { const top = el.getBoundingClientRect().top; return top >= 0 && top < innerHeight / 2; })), "the list of sections beside the text jumps to a section");
  say((await page.locator('footer a[href="privacy.html"]').count()) === 1, "the footer of every page leads here");
  await context.close();
}
say(errors.length === 0, `page errors and requests to the internet: ${errors.length}${errors.length ? ` ${[...new Set(errors)].join(" | ")}` : ""}`);

// ---------- Every state, at three widths, in light and dark ----------
const sound = async (tab: Page, what: string, file: string, width: Width, mode: Mode, full = false) => {
  await tab.waitForTimeout(150);
  await shoot(tab, `app/${file}-${width}-${mode}.jpg`, full);
  const got = await soundness(tab);
  const bad = [got.tooWide > 0 && `${got.tooWide}px too wide`, got.low.length && `low contrast: ${got.low.slice(0, 5).join(", ")}`, got.cut.length && `cut letters: ${got.cut.slice(0, 4).join(", ")}`, got.small.length && `small targets: ${got.small.slice(0, 5).join(", ")}`, got.sizes.length > 6 && `${got.sizes.length} text sizes: ${got.sizes.join(" ")}`].filter(Boolean);
  say(bad.length === 0, `${what}, ${width} ${mode}: ${bad.length ? bad.join("; ") : "sound"}`);
};
for (const width of Object.keys(widths) as Width[]) {
  for (const mode of ["light", "dark"] as Mode[]) {
    const window = await open(width, mode);
    await window.addInitScript((mode) => localStorage.setItem("proto-mode", mode), mode);
    const tab = await window.newPage();
    watch(tab);
    await as(tab, "Admin Sari");
    await sound(tab, "admin", "admin", width, mode, true);
    await tab.click("#published-more button");
    await sound(tab, "admin, all courses shown", "admin-all", width, mode, true);
    await tab.fill("#q", "zzzz");
    await tab.waitForSelector("[data-clear]");
    await sound(tab, "admin, nothing found", "admin-nothing", width, mode);
    await tab.click("[data-clear]");
    await tab.click("#published-more button");
    await tab.locator('#published-list li[data-id="21"] [data-take]').click();
    await sound(tab, "admin, the question for the 193-letter title", "admin-ask-long", width, mode);
    await tab.locator('dialog.ask button[value="yes"]').click();
    await answered(tab);
    await sound(tab, "admin, after taking off", "admin-taken-off", width, mode);
    if (width === "wide") {
      const seen = await tab.evaluate(() => { const row = document.querySelector('#off-list li[data-id="21"]')!.getBoundingClientRect(); const said = document.querySelector("#said")!.getBoundingClientRect(); return { scrolled: scrollY, inView: row.top >= said.bottom && row.bottom <= innerHeight }; });
      say(seen.scrolled > 300 && seen.inView, `on a wide screen, scrolled ${Math.round(seen.scrolled)} px down the list, the course is seen arriving under Taken off by an admin`);
    }
    await tab.click("#fail");
    await tab.locator('#off-list li[data-id="4005"] [data-allow]').click();
    await answered(tab);
    await tab.locator('#topic-list li[data-topic="Design"] [data-rename]').click();
    await tab.fill("#rename-field", "Other");
    await tab.keyboard.press("Enter");
    await tab.waitForFunction(() => document.querySelector("#rename-problem")?.textContent);
    await tab.click("#add-button");
    await tab.locator("#topics").scrollIntoViewIfNeeded();
    await sound(tab, "admin, a failed send, a refused rename and a refused new topic", "admin-problems", width, mode, true);
    await as(tab, "Rina");
    await sound(tab, "admin, refused", "admin-refused", width, mode);
    for (const [kind, file] of [["", "not-found"], ["?kind=error", "not-found-error"], ["?kind=refused", "not-found-refused"]] as const) {
      await tab.goto(`${at}/not-found.html${kind}`, { waitUntil: "networkidle" });
      await sound(tab, `not-found.html${kind}`, file, width, mode);
    }
    await tab.goto(`${at}/privacy.html`, { waitUntil: "networkidle" });
    await sound(tab, "privacy", "privacy", width, mode, true);
    await window.close();
  }
}
say(errors.length === 0, `page errors in the pictures' run: ${errors.length}${errors.length ? ` ${[...new Set(errors)].join(" | ")}` : ""}`);
await close();
console.log(wrong ? `${wrong} of ${steps} not as expected` : `all as expected (${steps} steps)`);
