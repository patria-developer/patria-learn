/**
 * Copies what the prototype shows from the running site into data/site-data.js: every published course as its card
 * shows it, the lesson lists of a few courses, and the lessons of "Intro to Git" as plain HTML.
 * `bun docs/prototype/tools/copy-data.ts`. Reads only.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { close, here, open } from "./lib";

const context = await open("desk", "light");
const page = await context.newPage();
const courses: any[] = [];
for (let n = 1; n <= 9; n++) {
  await page.goto(`/?page=${n}`, { waitUntil: "networkidle" });
  const found = await page.locator("article").evaluateAll((cards) =>
    cards.map((card) => {
      const link = card.querySelector("h2 a")!;
      const badges = [...card.querySelectorAll("span.truncate")].map((b) => b.textContent!);
      const cover = card.firstElementChild!;
      const big = cover.querySelector("span")!;
      const kind = cover.className.includes("bg-brand-sky") ? "sky" : cover.className.includes("bg-muted") ? "soft" : big.className.includes("bg-brand-white") ? "close" : "indigo";
      const by = card.querySelector("bdi");
      const meta = card.lastElementChild!.lastElementChild!.textContent!;
      return {
        href: link.getAttribute("href")!,
        id: Number(link.getAttribute("href")!.match(/\/courses\/(\d+)/)![1]),
        title: link.textContent!,
        description: card.querySelector("p")?.textContent ?? "",
        topic: badges.length > 1 ? badges[0] : (badges[0] && !["Beginner", "Intermediate", "Advanced"].includes(badges[0]) ? badges[0] : ""),
        level: badges.find((b) => ["Beginner", "Intermediate", "Advanced"].includes(b)) ?? "",
        author: by?.textContent ?? "",
        lessons: Number(meta.match(/(\d+) lessons?/)?.[1] ?? 0),
        cover: kind,
      };
    }),
  );
  if (!found.length || courses.some((c) => c.id === found[0].id)) break;
  courses.push(...found);
}
courses.forEach((course, index) => (course.newest = index));

/** The chapters and lessons a course page lists. */
async function outline(href: string) {
  await page.goto(href, { waitUntil: "networkidle" });
  return page.evaluate(() => {
    const chapters: { title: string; lessons: { title: string; href: string }[] }[] = [];
    const box = [...document.querySelectorAll("h2")].find((h) => h.textContent === "Lessons")!.parentElement!.parentElement!;
    for (const el of box.querySelectorAll("p, h3, a")) {
      if (el.tagName === "A") chapters.at(-1)?.lessons.push({ title: (el.querySelector("bdi, span:last-child") ?? el).textContent!.replace(/^\d+/, "").trim(), href: el.getAttribute("href")! });
      else if (/^\d+\./.test(el.textContent!)) chapters.push({ title: el.textContent!.replace(/^\d+\.\s*/, ""), lessons: [] });
    }
    return chapters;
  });
}
const outlines: Record<number, any> = {};
// Every course: the catalog of the fourth direction shows what is inside a course on its cover.
for (const course of courses) outlines[course.id] = await outline(course.href);

/** A lesson's body with only the tags that carry meaning. */
async function lesson(href: string) {
  await page.goto(href, { waitUntil: "networkidle" });
  return page.evaluate(() => {
    const body = document.querySelector("main h1")!.closest("div")!.parentElement!.parentElement!.nextElementSibling!;
    const clean = (node: Node): string => {
      if (node.nodeType === 3) return node.nodeValue!.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
      if (node.nodeType !== 1) return "";
      const el = node as Element;
      const inner = [...el.childNodes].map(clean).join("");
      const tag = el.tagName.toLowerCase();
      if (tag === "pre") return `<pre><code>${el.textContent!.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</code></pre>`;
      if (tag === "div" && el.parentElement === body) return `<aside class="callout">${inner}</aside>`;
      if (tag === "a") return `<a href="${el.getAttribute("href")}">${inner}</a>`;
      if (["p", "h2", "h3", "ul", "ol", "li", "strong", "em", "code", "br"].includes(tag)) return tag === "br" ? "<br>" : `<${tag}>${inner}</${tag}>`;
      return inner;
    };
    return { title: document.querySelector("h1")!.textContent!, html: [...body.childNodes].map(clean).join("\n") };
  });
}
const lessons: Record<string, any> = {};
for (const chapter of outlines[39]) for (const each of chapter.lessons) lessons[each.href] = await lesson(each.href);

// Members may write in any language, and the site's made-up courses have none in Arabic. This one is only in the prototype.
courses.splice(7, 0, { href: "#arabic", id: 9001, title: "مقدمة إلى Git", description: "احفظ عملك، وتراجع عن الأخطاء، واعمل مع الآخرين على GitHub دون أن تمحو عملهم.", topic: "Backend", level: "Beginner", author: "محمد", lessons: 4, cover: "sky", newest: 7.5, onlyInPrototype: true });

outlines[9001] = [{ title: "البداية", lessons: ["ما هو Git", "أول حفظ لك", "التراجع عن خطأ"].map((title) => ({ title, href: "#arabic" })) }, { title: "العمل مع الآخرين", lessons: [{ title: "الفروع", href: "#arabic" }] }];

// For the clickable prototype: the text of every lesson of every course, in a file of its own so the catalog stays light.
const all: Record<string, any> = { ...lessons };
for (const course of courses) {
  for (const chapter of outlines[course.id] ?? []) {
    for (const each of chapter.lessons) {
      if (!each.href.startsWith("/") || all[each.href]) continue;
      try { all[each.href] = await lesson(each.href); } catch (error) { console.log(`could not read ${each.href}: ${String(error).slice(0, 80)}`); }
    }
  }
}
// The Arabic course is only in the prototype, so its lessons are written here.
const arabic: [string, string, string][] = [
  ["#arabic-1", "ما هو Git", "<p>Git برنامج يحفظ نسخًا من عملك كلما طلبت منه ذلك. إذا أخطأت، تعود إلى نسخة سابقة بدل أن تبدأ من جديد.</p>\n<p>كل نسخة تسمى <strong>commit</strong>، ولها رسالة قصيرة تشرح ما تغيّر.</p>\n<pre><code>git --version</code></pre>\n<p>إذا ظهر رقم الإصدار فالبرنامج جاهز على حاسوبك.</p>"],
  ["#arabic-2", "أول حفظ لك", "<p>أنشئ مجلدًا جديدًا واطلب من Git أن يتابعه.</p>\n<pre><code>mkdir portfolio\ncd portfolio\ngit init -b main</code></pre>\n<p>أضف ملفًا، ثم احفظه برسالة واضحة.</p>\n<pre><code>git add index.html\ngit commit -m \"أضف الصفحة الأولى\"</code></pre>\n<aside class=\"callout\"><p>اكتب الرسالة كأنك تشرح التغيير لزميل لم يره.</p></aside>"],
  ["#arabic-3", "التراجع عن خطأ", "<p>غيّرت ملفًا ثم ندمت؟ قبل الحفظ يمكنك إعادة الملف كما كان.</p>\n<pre><code>git restore index.html</code></pre>\n<p>وبعد الحفظ، يصنع هذا الأمر نسخة جديدة تلغي السابقة، فلا يضيع شيء من التاريخ.</p>\n<pre><code>git revert HEAD</code></pre>"],
  ["#arabic-4", "الفروع", "<p>الفرع نسخة جانبية من مشروعك. تجرّب فيه فكرة دون أن تمسّ العمل الأصلي.</p>\n<pre><code>git switch -c تجربة</code></pre>\n<p>إذا نجحت الفكرة، ادمج الفرع في <code>main</code>. وإذا لم تنجح، احذفه.</p>\n<ul><li>فرع واحد لكل فكرة.</li><li>اسم يدل على ما فيه.</li></ul>"],
];
let nth = 0;
for (const chapter of outlines[9001]) for (const each of chapter.lessons) { const [href, title, html] = arabic[nth++]; each.href = href; all[href] = { title, html }; }
writeFileSync(join(here, "data/lessons.js"), `// Every lesson's text, copied from the running site by tools/copy-data.ts. Don't edit by hand: run the script again.\nwindow.LESSONS = ${JSON.stringify(all)};\n`);
console.log(`${Object.keys(all).length} lessons in data/lessons.js`);

mkdirSync(join(here, "data"), { recursive: true });
const topics = ["Frontend", "Backend", "Mobile", "Design", "English", "Bahasa Indonesia", "Other"];
writeFileSync(
  join(here, "data/site-data.js"),
  `// Copied from the running site by tools/copy-data.ts. Don't edit by hand: run the script again.\nwindow.SITE = ${JSON.stringify({ topics, levels: ["Beginner", "Intermediate", "Advanced"], courses, outlines, lessons }, null, 1)};\n`,
);
console.log(`${courses.length} courses (1 only in the prototype), outlines of ${Object.keys(outlines).length}, ${Object.keys(lessons).length} lessons`);
console.log(courses.map((c) => `${c.id} ${c.topic}/${c.level}/${c.cover} ${c.lessons} "${c.title.slice(0, 30)}" by ${c.author}`).join("\n"));
console.log(JSON.stringify(outlines[39]).slice(0, 400));
console.log(Object.values(lessons).map((l: any) => `${l.title}: ${l.html.length} letters`).join(" | "));
await close();
