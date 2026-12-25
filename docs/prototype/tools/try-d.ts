/**
 * Uses direction D's catalog the way a reader would and says what happened: search (also inside lesson titles),
 * Back and Forward, topics, level, order, the list view, an empty topic, a member's name, and going on with a lesson.
 * Also takes the pictures of those states. `bun docs/prototype/tools/try-d.ts` ends with "all as expected" or a count.
 */
import { close, docs, open, shoot } from "./lib";

const at = `${docs}/prototype/directions/d`;
let wrong = 0;
const say = (ok: boolean, what: string) => { if (!ok) wrong++; console.log(`${ok ? "ok  " : "WRONG"} ${what}`); };
const context = await open("wide", "light");
const page = await context.newPage();
const errors: string[] = [];
page.on("pageerror", (error) => errors.push(error.message));
const courses = () => page.locator("#shelves .course, #shelves .row").count();
const settle = () => page.waitForTimeout(450);

await page.goto(`${at}/catalog.html`, { waitUntil: "networkidle" });
const first = await page.evaluate(() => ({ shelves: [...document.querySelectorAll(".shelf h2")].map((el) => el.textContent), front: document.querySelector("#front h2")?.textContent, shown: document.querySelectorAll("#shelves .course").length, tabs: [...document.querySelectorAll("#tabs a")].map((el) => el.textContent) }));
say(first.front === "Intro to Git", `the front table holds the newest course: ${first.front}`);
say(first.shelves.length === 7, `shelves: ${first.shelves.join(", ")}`);
console.log(`     courses shown before any press: ${first.shown}; topics: ${first.tabs.join(" | ")}`);

// Search: a word that is only in a lesson's title.
await page.keyboard.press("/");
say(await page.evaluate(() => document.activeElement?.matches("#search input") ?? false), '"/" puts the cursor in the search box');
await page.keyboard.type("commit", { delay: 30 });
await settle();
const found = await page.evaluate(() => ({ n: document.querySelectorAll("#shelves .course").length, heading: document.querySelector("#found h2")?.textContent, marks: [...document.querySelectorAll("#shelves mark")].map((el) => el.closest(".hit")?.textContent), front: (document.querySelector("#top") as HTMLElement).hidden }));
say(found.n > 0 && found.marks.length > 0 && found.front, `"commit" finds ${found.n} courses by a lesson title (${found.heading}); the card says: ${found.marks.join(" / ")}`);
await shoot(page, "directions/d-search-wide-light-top.jpg", false);
await page.keyboard.press("Enter");
await settle();
await page.goBack();
await settle();
say((await courses()) === first.shown && (await page.inputValue("#search input")) === "" && !(await page.evaluate(() => (document.querySelector("#top") as HTMLElement).hidden)), `one Back after typing and Enter returns the whole catalog with an empty box (${await courses()} courses)`);
await page.goForward();
await settle();
say((await courses()) === found.n && (await page.inputValue("#search input")) === "commit", "Forward brings the search back");
for (const [q, least] of [["backend", 5], ["git github", 2], ["rina beginner", 2], ["zzzz", 0]] as const) {
  await page.goto(`${at}/catalog.html?q=${encodeURIComponent(q)}`, { waitUntil: "networkidle" });
  const n = await courses();
  say(least ? n >= least : n === 0 && (await page.locator("#nothing a").count()) === 1, `"${q}" shows ${n} courses${least ? "" : " and a way to clear it: " + (await page.locator("#nothing").innerText()).replace(/\n/g, " / ")}`);
}

// Topics, level, order.
await page.goto(`${at}/catalog.html`, { waitUntil: "networkidle" });
await page.click('#tabs a:has-text("Other")');
await settle();
say((await courses()) === 14 && page.url().includes("topic=Other"), `Other shows ${await courses()} courses, address ${page.url().split("/").pop()}`);
await page.selectOption("#pick-level", "advanced");
await settle();
say((await courses()) >= 1, `Other + Advanced shows ${await courses()}: ${await page.locator("#found h2").innerText()}`);
await page.goto(`${at}/catalog.html?topic=Frontend&level=advanced`, { waitUntil: "networkidle" });
say((await courses()) === 0 && (await page.locator("#nothing a").count()) === 1, `Frontend + Advanced: ${(await page.locator("#nothing").innerText()).replace(/\n/g, " / ")}`);
await page.goto(`${at}/catalog.html?topic=Mobile`, { waitUntil: "networkidle" });
const alone = (await page.locator("#nothing").innerText()).replace(/\n+/g, " / ");
say(/Nobody has written a Mobile course yet/.test(alone) && /Write the first one/.test(alone) && (await page.locator("#found").isHidden()), `Mobile alone: ${alone}`);
await page.goto(`${at}/catalog.html`, { waitUntil: "networkidle" });
say(await page.locator('.shelf:has(h2:text-is("Mobile")) .invite a').count() === 1, "the empty Mobile shelf invites a first course");
await page.selectOption("#pick-order", "title");
await settle();
const titles = await page.locator("#shelves h3").allInnerTexts();
say(titles.length === 31 && titles.every((title, i) => !i || titles[i - 1].localeCompare(title, "en", { sensitivity: "base" }) <= 0), `order by title shows all ${titles.length} in one list, sorted`);

// The list view, remembered.
await page.goto(`${at}/catalog.html`, { waitUntil: "networkidle" });
await page.click('.views button[data-view="list"]');
await settle();
say((await page.locator("#shelves .row").count()) === 31, `the list shows all ${await page.locator("#shelves .row").count()} courses as rows`);
await shoot(page, "directions/d-list-wide-light-top.jpg", false);
await page.reload({ waitUntil: "networkidle" });
say((await page.locator("#shelves .row").count()) === 31, "the list is still chosen after a reload");
await page.click('.views button[data-view="cards"]');

// A member.
say((await page.locator("#members, .members").count()) === 0, "there is no list of members at the bottom");
await page.click('#shelves .course .member:has-text("Bayu") >> nth=0');
await settle();
say((await courses()) === 4 && page.url().includes("author=Bayu"), `pressing Bayu's name on a card shows ${await courses()} courses under: ${(await page.locator("#found").innerText()).replace(/\n+/g, " / ")}`);
await shoot(page, "directions/d-member-wide-light-top.jpg", false);
await page.goBack();
await settle();
say((await courses()) === first.shown, `Back returns to the shelves (${await courses()} courses)`);
await page.click("#front .member");
await settle();
say(page.url().includes("author=Patria"), `the name on the front table opens ${decodeURIComponent(page.url().split("?")[1] ?? "")}`);

// Open the newest course, read to lesson 2, come back: the front table offers to go on.
await page.goto(`${at}/catalog.html`, { waitUntil: "networkidle" });
await page.click("#front .start");
await page.waitForLoadState("networkidle");
say(page.url().includes("/d/lesson.html"), `Start reading opens ${page.url().split("/").slice(-2).join("/")}`);
await page.goto(`${at}/lesson.html?l=91`, { waitUntil: "networkidle" });
await page.goto(`${at}/catalog.html`, { waitUntil: "networkidle" });
const block = await page.locator("#front .block").innerText().catch(() => "");
say(/Go on with lesson 2 of 5/.test(block), `back on the catalog: ${block.replace(/\n/g, " / ")}`);
await shoot(page, "directions/d-goon-wide-light-top.jpg", false);
await page.click("#front .block a");
await page.waitForLoadState("networkidle");
say(page.url().endsWith("lesson.html?l=91"), `that link opens ${page.url().split("/").pop()}`);
say(errors.length === 0, `page errors: ${errors.length}${errors.length ? " " + errors.join(" | ") : ""}`);
await context.close();
await close();
console.log(wrong ? `${wrong} not as expected` : "all as expected");
