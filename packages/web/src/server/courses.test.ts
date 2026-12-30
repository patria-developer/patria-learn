import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { catalogFront, cleanSearch, countPublished, coursesPerPage, coursesPerShelf, levels, listPublished, moreCourses, moreCoursesShown, publishedAuthor, publishedCourse, publishedLesson } from "./courses";
import { useTestDatabase } from "./db/for-tests";
import { chapters, courses, lessons, members, topics } from "./db/schema";

let db: Awaited<ReturnType<typeof useTestDatabase>>;
beforeAll(async () => {
  db = await useTestDatabase();
}, 30_000);
beforeEach(async () => {
  await db.execute(sql`truncate members, topics, courses, chapters, lessons restart identity cascade`);
  await db.insert(topics).values([
    { name: "Backend", position: 10 },
    { name: "Design", position: 20 },
  ]);
});
const [backend, design] = [1, 2];
const usual = { level: "Beginner" as const, topicId: 1, authorName: "Dimas", status: "published" as const };
const body = { type: "doc", content: [] };

type New = Partial<typeof courses.$inferInsert> & { chapters?: [title: string, ...lessons: string[]][] };

/** Published in January unless told otherwise. Gives its number, and the numbers of its lessons in the order they were added. */
async function add({ chapters: outline = [], ...course }: New = {}) {
  const values = { ...usual, title: "Intro to Git", publishedAt: new Date("2026-01-01"), ...course };
  const [{ id } = { id: 0 }] = await db.insert(courses).values(values).returning();
  const lessonIds: number[] = [];
  for (const [position, [title, ...titles]] of outline.entries()) {
    const [chapter] = await db.insert(chapters).values({ courseId: id, title, position }).returning();
    for (const [place, lesson] of titles.entries()) {
      const [added] = await db.insert(lessons).values({ chapterId: chapter!.id, title: lesson, position: place, body }).returning();
      lessonIds.push(added!.id);
    }
  }
  return { id, lessonIds };
}
const addMany = (amount: number, course: Partial<typeof courses.$inferInsert> = {}) =>
  db.insert(courses).values(
    Array.from({ length: amount }, (_, index) => ({
      ...usual,
      title: `Course ${index + 1}`,
      publishedAt: new Date(2026, 0, index + 1),
      ...course,
    })),
  );
const titles = async (asked: Parameters<typeof listPublished>[0]) => (await listPublished(asked)).courses.map((course) => course.title);
/** Searches the way a page does. */
const find = (words: string) => titles({ search: cleanSearch(words) });

for (const status of ["draft", "unpublished"] as const) {
  test(`a course that is ${status} never comes out`, async () => {
    await db.insert(topics).values({ name: "Falconry", position: 30 });
    const shown = await add({ title: "Shown", description: "Open to all", authorName: "Rani", topicId: 3, chapters: [["One", "First", "Second"]] });
    const secret = await add({
      title: "Zebra stripes", description: "Quagga history", authorName: "Okapi", topicId: 3, status, publishedAt: new Date("2026-12-01"),
      chapters: [["Hoofbeats", "Gallop", "Canter"]],
    });

    const searches = ["", "zebra", "Zebra stripes", "quagga", "okapi", "falconry", "zebra shown", "shown", "falconry okapi", "e", "%", "_", "' or 1=1 --"];
    for (const topicId of [undefined, 3, backend]) {
      for (const search of searches) {
        for (const page of [1, 2, 99]) {
          const found = await listPublished({ topicId, search, page });
          const asked = JSON.stringify({ topicId, search, page });
          expect(JSON.stringify(found), asked).not.toMatch(/zebra|quagga|okapi/i);
          expect(found.total, asked).toBe(found.courses.length);
          expect(found.courses.every((course) => course.id === shown.id), asked).toBe(true);
        }
      }
    }
    expect(await titles({ topicId: 3, search: "falconry" })).toEqual(["Shown"]);

    expect(await publishedCourse(secret.id)).toBeUndefined();
    for (const lesson of secret.lessonIds) {
      expect(await publishedLesson(secret.id, lesson)).toBeUndefined();
      expect(await publishedLesson(shown.id, lesson)).toBeUndefined();
    }
    expect(await publishedLesson(secret.id, shown.lessonIds[0]!)).toBeUndefined();
    expect(JSON.stringify([await publishedCourse(shown.id), await publishedLesson(shown.id, shown.lessonIds[1]!)])).not.toMatch(/hoofbeats|gallop|canter/i);
  });
}

test("a course leaves every page when it is unpublished, and comes back when it is published again", async () => {
  const { id, lessonIds } = await add({ chapters: [["One", "First"]] });
  const seen = async () => [(await listPublished()).total, Boolean(await publishedCourse(id)), Boolean(await publishedLesson(id, lessonIds[0]!))];
  expect(await seen()).toEqual([1, true, true]);
  await db.update(courses).set({ status: "unpublished" });
  expect(await seen()).toEqual([0, false, false]);
  await db.update(courses).set({ status: "published" });
  expect(await seen()).toEqual([1, true, true]);
});

test("a course or lesson that doesn't exist, or a lesson of another course, is undefined", async () => {
  const git = await add({ chapters: [["One", "First"]] });
  const css = await add({ title: "CSS", chapters: [["One", "Colors"]] });
  expect(await publishedCourse(999)).toBeUndefined();
  expect(await publishedLesson(git.id, 999)).toBeUndefined();
  expect(await publishedLesson(999, git.lessonIds[0]!)).toBeUndefined();
  expect(await publishedLesson(git.id, css.lessonIds[0]!)).toBeUndefined();
});

test("the database refuses a published course without a date, and an unknown level or status", async () => {
  await expect(add({ publishedAt: null })).rejects.toThrow();
  await expect(add({ level: "Expert" as "Advanced" })).rejects.toThrow();
  await expect(add({ status: "hidden" as "draft" })).rejects.toThrow();
  await add({ publishedAt: null, status: "draft" });
});

test("the newest published course is first, whichever was written first", async () => {
  await add({ title: "Newest", publishedAt: new Date("2026-03-01") });
  await add({ title: "Oldest", publishedAt: new Date("2026-01-01") });
  await add({ title: "Middle", publishedAt: new Date("2026-02-01") });
  expect(await titles({})).toEqual(["Newest", "Middle", "Oldest"]);
});

test("courses published at the same moment keep one order, so none is shown twice or skipped", async () => {
  await addMany(25, { publishedAt: new Date("2026-01-01") });
  // Postgres hands rows back in another order after they are written again.
  await db.update(courses).set({ description: "changed" }).where(sql`${courses.id} % 3 = 0`);
  const all = [...(await titles({ page: 1 })), ...(await titles({ page: 2 })), ...(await titles({ page: 3 }))];
  expect(all).toEqual(Array.from({ length: 25 }, (_, index) => `Course ${25 - index}`));
});

test.each([
  { amount: 0, pageCount: 1, last: 0 },
  { amount: 1, pageCount: 1, last: 1 },
  { amount: 12, pageCount: 1, last: 12 },
  { amount: 13, pageCount: 2, last: 1 },
  { amount: 25, pageCount: 3, last: 1 },
])("$amount courses fill $pageCount pages, with $last on the last one", async ({ amount, pageCount, last }) => {
  if (amount) await addMany(amount);
  const first = await listPublished();
  expect(first).toMatchObject({ total: amount, page: 1, pageCount });
  expect(first.courses).toHaveLength(Math.min(amount, coursesPerPage));
  for (const page of [pageCount, pageCount + 1, 1e9]) {
    const end = await listPublished({ page });
    expect(end, `page ${page}`).toMatchObject({ total: amount, page: pageCount, pageCount });
    expect(end.courses, `page ${page}`).toHaveLength(last);
  }
});

test.each([0, -1, NaN, 1.1, 1.5])("page %d is page 1", async (page) => {
  await addMany(25);
  const list = await listPublished({ page });
  expect(list.page).toBe(1);
  expect(list.courses[0]?.title).toBe("Course 25");
});

test("the pages, the total and the topic filter work together with a search", async () => {
  await addMany(13, { title: "Git" });
  await addMany(2, { title: "Git", topicId: design });
  await addMany(3, { title: "Color", topicId: design });
  expect(await listPublished({ search: "git" })).toMatchObject({ total: 15, pageCount: 2 });
  expect(await listPublished({ topicId: backend, search: "git", page: 2 })).toMatchObject({ total: 13, page: 2, pageCount: 2 });
  for (const page of [3, 1e9, 1e18, 1e300]) {
    const end = await listPublished({ topicId: backend, search: "git", page });
    expect(end, `page ${page}`).toMatchObject({ total: 13, page: 2, pageCount: 2 });
    expect(end.courses, `page ${page}`).toHaveLength(1);
  }
  for (const page of [3, 1e18, 1e300]) expect(await listPublished({ search: "nothing has this", page }), `page ${page}`).toEqual({ courses: [], total: 0, page: 1, pageCount: 1 });
  expect(await listPublished({ topicId: design })).toMatchObject({ total: 5, pageCount: 1 });
  expect(await listPublished({ topicId: design, search: "git" })).toMatchObject({ total: 2 });
  expect(await listPublished({ topicId: 999 })).toMatchObject({ total: 0, courses: [] });
});

describe("the filters and the order", () => {
  const start = new Date("2026-01-01");
  const day = (days: number) => new Date(start.getTime() + days * 86_400_000);
  beforeEach(async () => {
    await add({ title: "banana Git", publishedAt: day(1), chapters: [["One", "a", "b", "c"]] });
    await add({ title: "Apple", description: "git", publishedAt: day(2), level: "Advanced", chapters: [["One", "a"]] });
    await add({ title: "Cherry git", publishedAt: day(3), topicId: design });
    await add({ title: "Éclair", authorName: "Git Dimas", publishedAt: day(4), topicId: design, level: "Advanced", chapters: [["One", "a", "b"]] });
    await add({ title: "Draft git", status: "draft", publishedAt: null });
    await add({ title: "Unpublished git", status: "unpublished", topicId: design });
  });

  test.each(["", "git", "nothing has this"])("a choice shows as many courses as it says, with the search %j", async (search) => {
    const counts = await countPublished(search);
    const amount = (topicId?: number, level?: string) => counts.filter((each) => (!topicId || each.topicId === topicId) && (!level || each.level === level)).reduce((sum, each) => sum + each.courses, 0);
    expect(amount()).toBe(search.startsWith("nothing") ? 0 : 4);
    for (const topicId of [undefined, backend, design]) {
      for (const level of [undefined, ...levels]) expect((await listPublished({ topicId, level, search })).total, `${topicId} ${level}`).toBe(amount(topicId, level));
    }
  });

  test("a level goes with a topic, a search and the pages", async () => {
    expect(await titles({ level: "Advanced" })).toEqual(["Éclair", "Apple"]);
    expect(await titles({ level: "Advanced", topicId: design })).toEqual(["Éclair"]);
    expect(await titles({ level: "Advanced", topicId: backend, search: "git" })).toEqual(["Apple"]);
    expect(await titles({ level: "Intermediate" })).toEqual([]);
    await addMany(13, { level: "Intermediate" });
    expect(await listPublished({ level: "Intermediate", page: 2 })).toMatchObject({ total: 13, page: 2, pageCount: 2 });
  });

  test("the order is the newest, or for a search the closest, unless another one was picked", async () => {
    expect(await titles({})).toEqual(["Éclair", "Cherry git", "Apple", "banana Git"]);
    expect(await titles({ search: "git" })).toEqual(["Cherry git", "banana Git", "Éclair", "Apple"]);
    expect(await titles({ search: "git", sort: "newest" })).toEqual(["Éclair", "Cherry git", "Apple", "banana Git"]);
    await add({ title: "“Demo” of git", publishedAt: day(0) });
    await add({ title: "Zebra git", publishedAt: day(0) });
    for (const search of ["", "git"]) {
      // Capital letters and accents say nothing. A course without lessons is only short because it isn't there yet, so it is last.
      expect(await titles({ search, sort: "title" }), search).toEqual(["“Demo” of git", "Apple", "banana Git", "Cherry git", "Éclair", "Zebra git"]);
      expect((await titles({ search, sort: "short" })).slice(0, 4), search).toEqual(["Apple", "Éclair", "banana Git", "Cherry git"]);
    }
  });

  test("in every order each course is on one page, also when many are the same", async () => {
    await addMany(30, { title: "Same git", publishedAt: start });
    for (const search of ["", "git"]) {
      for (const sort of [undefined, "newest", "title", "short"] as const) {
        const ids = (await Promise.all([1, 2, 3].map((page) => listPublished({ search, sort, page })))).flatMap((list) => list.courses.map((course) => course.id));
        expect(new Set(ids).size, `${search} ${sort}`).toBe(34);
      }
    }
  });
});

test("a course is counted and shown once, with all its lessons", async () => {
  await add({ title: "Long", chapters: [["One", "a", "b", "c"], ["Two", "d", "e", "f", "g"], ["Empty"]] });
  await add({ title: "Only a chapter", chapters: [["One"]] });
  await add({ title: "Bare" });
  const { total, courses: list } = await listPublished();
  expect(total).toBe(3);
  expect(Object.fromEntries(list.map((course) => [course.title, course.lessonCount]))).toEqual({ Long: 7, "Only a chapter": 0, Bare: 0 });
  // The card and the course page say the same number.
  for (const course of list) expect((await publishedCourse(course.id))?.lessonCount, course.title).toBe(course.lessonCount);
});

test("a course without lessons opens, with nothing to read", async () => {
  const bare = await add();
  const chapterOnly = await add({ chapters: [["One"]] });
  for (const { id } of [bare, chapterOnly]) expect(await publishedCourse(id)).toMatchObject({ title: "Intro to Git", chapters: [], lessonCount: 0 });
});

test("a card and a course page say who wrote it, its topic and its level", async () => {
  const facts = { title: "Color", description: "Mix them", level: "Advanced", cover: "sky", author: "Rani", topic: { id: design, name: "Design" } };
  const { id } = await add({ title: "Color", description: "Mix them", level: "Advanced", cover: "sky", authorName: "Rani", topicId: design });
  expect((await listPublished()).courses[0]).toMatchObject(facts);
  expect(await publishedCourse(id)).toMatchObject(facts);
});

test("a course page says what readers will learn and need first, and a card leaves them out", async () => {
  const brief = { outcomes: ["Mix two colors", "Pick a third"], prerequisites: "Paint" };
  const { id } = await add({ title: "Color", ...brief });
  const { id: bare } = await add({ title: "Bare" });
  expect(await publishedCourse(id)).toMatchObject(brief);
  expect(await publishedCourse(bare)).toMatchObject({ outcomes: [], prerequisites: "" });
  for (const card of (await listPublished()).courses) expect(card).not.toHaveProperty("outcomes");
});

test("previous and next go from chapter to chapter, and past an empty one", async () => {
  const { id, lessonIds } = await add({ chapters: [["Start", "a", "b"], ["Empty"], ["End", "c"]] });
  expect((await publishedCourse(id))?.chapters.map((chapter) => [chapter.title, chapter.lessons.map((lesson) => lesson.title)])).toEqual([["Start", ["a", "b"]], ["End", ["c"]]]);
  const steps = await Promise.all(lessonIds.map((lesson) => publishedLesson(id, lesson)));
  expect(steps.map((at) => [at?.lesson.chapter, at?.lesson.number, at?.previous?.title, at?.lesson.title, at?.next?.title])).toEqual([
    ["Start", 1, undefined, "a", "b"],
    ["Start", 2, "a", "b", "c"],
    ["End", 3, "b", "c", undefined],
  ]);
  expect(steps[0]?.course.lessonCount).toBe(3);
});

test("chapters and lessons follow their position, and their number when the position is the same", async () => {
  const { id } = await add();
  const inserted = await db.insert(chapters).values([
    { courseId: id, title: "Third", position: 9 },
    { courseId: id, title: "First", position: 1 },
    { courseId: id, title: "Second, added first", position: 5 },
    { courseId: id, title: "Second, added last", position: 5 },
  ]).returning();
  // Backwards, so the lessons' own numbers don't give the right order by luck.
  for (const chapter of inserted.toReversed()) {
    await db.insert(lessons).values([
      { chapterId: chapter.id, title: "z", position: 9, body },
      { chapterId: chapter.id, title: "x", position: 1, body },
      { chapterId: chapter.id, title: "y1", position: 5, body },
      { chapterId: chapter.id, title: "y2", position: 5, body },
    ]);
  }
  // Written again, the rows lie in another order in the table.
  await db.update(chapters).set({ title: "Second, added first" }).where(eq(chapters.title, "Second, added first"));
  await db.update(lessons).set({ title: "y1" }).where(eq(lessons.title, "y1"));
  const outline = (await publishedCourse(id))!.chapters;
  expect(outline.map((chapter) => chapter.title)).toEqual(["First", "Second, added first", "Second, added last", "Third"]);
  for (const chapter of outline) expect(chapter.lessons.map((lesson) => lesson.title), chapter.title).toEqual(["x", "y1", "y2", "z"]);
});

test("a lesson has its text exactly as it was saved, also when that is no lesson at all", async () => {
  const { id, lessonIds } = await add({ chapters: [["One", "First", "Second"]] });
  const text = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Halo 😀 \\ \" '" }] }] };
  await db.update(lessons).set({ body: text }).where(eq(lessons.id, lessonIds[0]!));
  await db.execute(sql`update lessons set body = 'null' where id = ${lessonIds[1]!}`);
  expect((await publishedLesson(id, lessonIds[0]!))?.lesson.body).toEqual(text);
  expect((await publishedLesson(id, lessonIds[1]!))?.lesson).toMatchObject({ title: "Second", body: null });
});

test("a lesson that is deleted while its page loads is missing, not an error", async () => {
  const shared = globalThis as { patriaDb?: unknown };
  try {
    for (const question of [1, 2, 3]) {
      const { id, lessonIds } = await add({ chapters: [["One", "First"]] });
      let asked = 0;
      shared.patriaDb = new Proxy(db, {
        get(target, key) {
          if (key === "select" && ++asked === question) void target.delete(lessons).where(eq(lessons.id, lessonIds[0]!)).execute();
          return Reflect.get(target, key);
        },
      });
      expect(await publishedLesson(id, lessonIds[0]!), `deleted before question ${question}`).toBeUndefined();
    }
  } finally {
    shared.patriaDb = db;
  }
});

test("each word is looked for in the title, the description, the author's name and the topic", async () => {
  await add({ title: "Intro to Git", description: "Save your work", authorName: "Dimas Saputra" });
  await add({ title: "Color", description: "Mix paint", authorName: "Rani", topicId: design });
  for (const words of ["git", "GIT", "work", "saputra", "backend", "dimas git", "git   backend\tsave", "ntr"]) expect(await find(words), words).toEqual(["Intro to Git"]);
  // Every word has to be there.
  for (const words of ["git rani", "git zebra", "design git"]) expect(await find(words), words).toEqual([]);
});

test("the level on a card can be searched too", async () => {
  await add({ title: "Intro to Git" });
  await add({ title: "Git inside out", level: "Advanced" });
  expect(await find("git advanced")).toEqual(["Git inside out"]);
});

test("an accent typed as its own sign is the same letter", async () => {
  await add({ title: "Caf\u00e9 websites" });
  expect(await find("cafe\u0301")).toEqual(["Caf\u00e9 websites"]);
});

test("a search that nobody cleaned first is cleaned here", async () => {
  await add({ title: "Intro to Git" });
  expect(await titles({ search: "  git\0 " })).toEqual(["Intro to Git"]);
});

test("signs that mean something to a database are only signs", async () => {
  const named = ["100% CSS", "snake_case", "C:\\temp", "It's \"quoted\"", "Plain"];
  for (const title of named) await add({ title });
  const expected: Record<string, string[]> = {
    "%": ["100% CSS"], _: ["snake_case"], "\\": ["C:\\temp"], "'": [named[3]!], '"': [named[3]!], "0%": ["100% CSS"], "e_c": ["snake_case"], "\\t": ["C:\\temp"],
    "pl%n": [], pl_in: [], "\\%": [], "\\\\": [], "'; drop table courses; --": [],
  };
  for (const [words, found] of Object.entries(expected)) expect(await find(words), words).toEqual(found);
});

test("the signs around and between words don't matter", async () => {
  const [keyboard, emails, c, node] = ["Keyboard friendly pages", "Writing emails", "C++ and C# side by side", "Node.js, .NET and 100% CSS"] as const;
  for (const title of [keyboard, c, node]) await add({ title });
  await add({ title: emails, description: "It’s for O’Brien, and for everyone else." });
  const expected: Record<string, string[]> = {
    "keyboard-friendly": [keyboard], "friendly, keyboard": [keyboard], "(keyboard)": [keyboard], "keyboard?": [keyboard], "“keyboard friendly”": [keyboard], "pages / keyboard": [keyboard], "keyboard & pages": [keyboard], "keyboard。": [keyboard],
    "#keyboard": [keyboard], "@keyboard": [keyboard], "*keyboard*": [keyboard], "_keyboard_": [keyboard], "...keyboard": [keyboard], "`keyboard`": [keyboard], "<keyboard>": [keyboard], "keyboard=": [keyboard],
    // A phone types a curved apostrophe, and so may the author.
    "o'brien": [emails], "o’brien": [emails], "it’s": [emails], "e-mail": [emails],
    // These signs are part of a name.
    "c++": [c], "c#": [c], "node.js": [node], ".net": [node], "100%": [node], "css.": [node],
    "keyboard-zebra": [], "keyboard, zebra": [],
  };
  for (const [words, found] of Object.entries(expected)) expect(await find(words), words).toEqual(found);
});

test("a course is found by the title of a lesson that readers can see", async () => {
  await add({ title: "Intro to Git", chapters: [["Start", "Your first commit", "Branches"]] });
  const { lessonIds } = await add({ title: "Unwritten", chapters: [["Start", "Nothing about falcons"]] });
  await db.update(lessons).set({ empty: true }).where(eq(lessons.id, lessonIds[0]!));
  await add({ title: "Draft", status: "draft", publishedAt: null, chapters: [["Start", "A secret commit"]] });
  expect(await find("your first commit")).toEqual(["Intro to Git"]);
  // One word in the title, one in a lesson, one in another lesson.
  expect(await find("git commit branches")).toEqual(["Intro to Git"]);
  for (const words of ["falcons", "secret", "commit zebra"]) expect(await find(words), words).toEqual([]);
});

test("the closest courses come first: words of the title, then anything on the card, then a lesson", async () => {
  const on = (day: number) => ({ publishedAt: new Date(2026, 0, day) });
  await add({ title: "Git from zero", ...on(1) });
  await add({ title: "Teamwork", description: "With git.", ...on(2) });
  await add({ title: "Digital drawing", ...on(3) });
  await add({ title: "Tools", chapters: [["Start", "Git"]], ...on(4) });
  await add({ title: "Intro to Git", ...on(5) });
  expect(await find("git")).toEqual(["Intro to Git", "Git from zero", "Digital drawing", "Teamwork", "Tools"]);
  // Without a search, the newest.
  expect(await find("")).toEqual(["Intro to Git", "Tools", "Digital drawing", "Teamwork", "Git from zero"]);
  // A sign before the word changes nothing.
  const signed = ["“Git” for designers", "(Git) in short", "CSS/Git", "Mini-Git", "C# and .NET"];
  for (const title of signed) await add({ title, ...on(0) });
  expect((await find("git")).slice(0, 6).toSorted()).toEqual(["Git from zero", "Intro to Git", ...signed.slice(0, 4)].toSorted());
  await add({ title: "Tools for work", description: "For C# and .NET", ...on(6) });
  for (const words of ["c#", ".net"]) expect(await find(words), words).toEqual(["C# and .NET", "Tools for work"]);
});

test("a single letter between signs doesn't find every course that has it", async () => {
  for (const title of ["A/B testing", "A better way", "I/O in Node.js", "Plan B", "Writing emails", "犬と猫"]) await add({ title });
  const expected: Record<string, string[]> = { "a/b": ["A/B testing"], "I/O": ["I/O in Node.js"], "plan-b": ["Plan B"], "e-mail": ["Writing emails"], "猫/犬": ["犬と猫"], "x/y": [] };
  for (const [words, found] of Object.entries(expected)) expect(await find(words), words).toEqual(found);
  expect(await find("b, plan")).toEqual(["Plan B"]);
});

test("a word with any sign in it is looked for in titles as it is", async () => {
  for (const title of ["हिन्दी में CSS", "Why? (a+b)* [x] {2} ^$ | \\d .", "Emoji 😀 first"]) await add({ title });
  for (const words of ["हिन्दी", "(a+b)*", "[x]", "{2}", "^$", "\\d", "why?", "😀"]) expect(await find(words), words).toHaveLength(1);
});

test("a search works in any language", async () => {
  await add({ title: "Git入門 😀" });
  await add({ title: "Ölfarben für ПРИВЕТ" });
  for (const words of ["入門", "git入", "😀"]) expect(await find(words), words).toEqual(["Git入門 😀"]);
  for (const words of ["ölfarben", "FÜR", "привет"]) expect(await find(words), words).toEqual(["Ölfarben für ПРИВЕТ"]);
});

test("only spaces is no search, and odd spaces are plain ones", async () => {
  await addMany(3);
  for (const words of ["", "   ", "\t\n\r", "\u3000\u00a0", "\0", "\0 \u0007"]) {
    expect(cleanSearch(words), JSON.stringify(words)).toBe("");
    expect(await find(words), JSON.stringify(words)).toHaveLength(3);
  }
  expect(cleanSearch("  intro\u3000to \n\0 git ")).toBe("intro to git");
});

test("a search is cut at 100 letters, and what is left is still searched", async () => {
  await add({ title: `${"a".repeat(120)} end` });
  for (const words of ["a".repeat(10_000), ` ${"a".repeat(10_000)}`]) expect(cleanSearch(words)).toBe("a".repeat(100));
  expect(await find("a".repeat(10_000))).toHaveLength(1);
  expect(await find("a ".repeat(5_000))).toHaveLength(1);
  // The cut falls on a space.
  expect(cleanSearch(`${"a".repeat(99)} end`)).toBe("a".repeat(99));
});

test("an emoji on the 100th letter is kept or left out, never cut in half", async () => {
  const title = `${"a".repeat(99)}😀 end`;
  await add({ title });
  expect(cleanSearch(title).isWellFormed()).toBe(true);
  expect(await find(title)).toEqual([title]);
});

test("a course in a hidden topic stays in the catalog", async () => {
  await add({ topicId: design });
  await db.update(topics).set({ hidden: true }).where(eq(topics.id, design!));
  expect(await find("design")).toEqual(["Intro to Git"]);
});

test("a lesson with nothing in it isn't listed, counted or opened, and previous and next go past it", async () => {
  const { id, lessonIds } = await add({ chapters: [["Start", "a", "not yet", "b"], ["Only planned", "later", "much later"], ["End", "c", "last"]] });
  const [a, notYet, b, later, muchLater, c, last] = lessonIds;
  for (const lesson of [notYet, later, muchLater, last]) await db.update(lessons).set({ empty: true }).where(eq(lessons.id, lesson!));

  const course = (await publishedCourse(id))!;
  expect(course.chapters.map((chapter) => [chapter.title, chapter.lessons.map((lesson) => lesson.title)])).toEqual([["Start", ["a", "b"]], ["End", ["c"]]]);
  expect(course.lessonCount).toBe(3);
  expect((await listPublished()).courses[0]?.lessonCount).toBe(3);

  for (const lesson of [notYet, later, muchLater, last]) expect(await publishedLesson(id, lesson!)).toBeUndefined();
  const steps = await Promise.all([a, b, c].map((lesson) => publishedLesson(id, lesson!)));
  expect(steps.map((at) => [at?.lesson.number, at?.previous?.title, at?.lesson.title, at?.next?.title])).toEqual([
    [1, undefined, "a", "b"],
    [2, "a", "b", "c"],
    [3, "b", "c", undefined],
  ]);
});

describe("the front of the catalog", () => {
  const day = (days: number) => new Date(2026, 0, days);
  const shelves = async () => (await catalogFront()).shelves.map((shelf) => [shelf.topic?.name, shelf.courses.map((course) => course.title), shelf.total, shelf.inTopic]);

  test("without a course there is nothing in front, and every topic has an empty shelf", async () => {
    expect(await catalogFront()).toEqual({
      front: undefined,
      alsoNew: [],
      shelves: [
        { topic: { id: backend, name: "Backend" }, courses: [], total: 0, inTopic: 0 },
        { topic: { id: design, name: "Design" }, courses: [], total: 0, inTopic: 0 },
      ],
    });
  });

  test("the newest course stands in front with its readable lessons, then the next three", async () => {
    await add({ title: "Old", publishedAt: day(1), chapters: [["One", "x"]] });
    await add({ title: "Second", publishedAt: day(4) });
    const { lessonIds } = await add({ title: "Newest", publishedAt: day(5), authorName: "Rani", chapters: [["Start", "a", "not yet"], ["Empty"], ["Planned", "later"], ["End", "b"]] });
    for (const lesson of [lessonIds[1]!, lessonIds[2]!]) await db.update(lessons).set({ empty: true }).where(eq(lessons.id, lesson));
    await add({ title: "Third", publishedAt: day(3) });
    await add({ title: "Fourth", publishedAt: day(2) });

    const { front, alsoNew } = await catalogFront();
    expect(front).toMatchObject({ title: "Newest", author: "Rani", level: "Beginner", lessonCount: 2, topic: { id: backend, name: "Backend" } });
    expect(front?.chapters.map((chapter) => [chapter.title, chapter.lessons.map((lesson) => [lesson.id, lesson.title])])).toEqual([["Start", [[lessonIds[0], "a"]]], ["End", [[lessonIds[3], "b"]]]]);
    expect(alsoNew.map((course) => course.title)).toEqual(["Second", "Third", "Fourth"]);
  });

  test("a card on a shelf says what a card in the list says", async () => {
    await add({ description: "Save your work", cover: "sky", chapters: [["One", "a", "b"]] });
    const { front, shelves: all } = await catalogFront();
    const { courses: list } = await listPublished();
    expect(all[0]?.courses).toEqual(list);
    expect(front).toMatchObject(list[0]!);
  });

  test("a shelf has the newest courses of its topic, and says how many there are", async () => {
    await addMany(coursesPerShelf + 2);
    await add({ title: "Color", topicId: design, publishedAt: day(1) });
    await db.update(topics).set({ position: 5 }).where(eq(topics.id, design!));
    expect(await shelves()).toEqual([
      ["Design", ["Color"], 1, 1],
      ["Backend", ["Course 8", "Course 7", "Course 6", "Course 5", "Course 4", "Course 3"], 8, 8],
    ]);
  });

  test("courses published at the same moment keep one order", async () => {
    await addMany(8, { publishedAt: day(1) });
    await db.update(courses).set({ description: "changed" }).where(sql`${courses.id} % 2 = 0`);
    const { front, alsoNew, shelves: all } = await catalogFront();
    expect([front?.id, ...alsoNew.map((course) => course.id)]).toEqual([8, 7, 6, 5]);
    expect(all[0]?.courses.map((course) => course.id)).toEqual([8, 7, 6, 5, 4, 3]);
  });

  test("a course in a hidden topic stands on a last shelf, whatever the other topics are called", async () => {
    await db.insert(topics).values({ name: "Falconry", position: 1, hidden: true });
    await add({ title: "Hawks", topicId: 3, publishedAt: day(3) });
    await add({ title: "Color", topicId: design, publishedAt: day(2) });
    expect(await shelves()).toEqual([["Backend", [], 0, 0], ["Design", ["Color"], 1, 1], [undefined, ["Hawks"], 1, 0]]);

    await db.insert(topics).values({ name: "Other", position: 15 });
    await add({ title: "Odds", topicId: 4, publishedAt: day(1) });
    expect(await shelves()).toEqual([["Backend", [], 0, 0], ["Other", ["Odds"], 1, 1], ["Design", ["Color"], 1, 1], [undefined, ["Hawks"], 1, 0]]);
    expect((await listPublished({ topicId: 4 })).total).toBe(1);

    await db.update(topics).set({ hidden: true }).where(eq(topics.id, 4));
    expect(await shelves()).toEqual([["Backend", [], 0, 0], ["Design", ["Color"], 1, 1], [undefined, ["Hawks", "Odds"], 2, 0]]);
  });

  for (const status of ["draft", "unpublished", "taken off"] as const) {
    test(`a course that is ${status} is nowhere in front`, async () => {
      await db.insert(topics).values({ name: "Falconry", position: 30, hidden: true });
      await add({ title: "Shown", chapters: [["One", "First"]] });
      const secret = { title: "Zebra stripes", authorName: "Okapi", publishedAt: day(300), chapters: [["Hoofbeats", "Gallop"]] as New["chapters"] };
      const kept = status === "taken off" ? { status: "unpublished" as const, takenOffAt: day(301) } : { status };
      for (const topicId of [backend, design, 3]) await add({ ...secret, ...kept, topicId });
      const found = await catalogFront();
      expect(JSON.stringify(found)).not.toMatch(/zebra|okapi|hoofbeats|gallop/i);
      expect(found.front?.title).toBe("Shown");
      expect(found.shelves.map((shelf) => [shelf.total, shelf.inTopic])).toEqual([[1, 1], [0, 0]]);
    });
  }
});

describe("a member's courses", () => {
  const rani = { authorId: "rani", authorName: "Rani" };
  beforeEach(async () => {
    await db.insert(members).values([
      { id: "rani", name: "Rani", email: "rani@example.com" },
      { id: "okapi", name: "Okapi", email: "okapi@example.com" },
    ]);
    await add({ ...rani, title: "Git", publishedAt: new Date("2026-02-01"), chapters: [["One", "a", "b"]] });
    await add({ ...rani, title: "Color", topicId: design, level: "Advanced", publishedAt: new Date("2026-03-01") });
    await add({ authorId: "okapi", authorName: "Rani", title: "Another Rani's git" });
    await add({ title: "Nobody's git", authorName: "Rani" });
  });

  test("only theirs come out, whoever else has the same name, also with filters, a search and an order", async () => {
    expect(await titles({ author: "rani" })).toEqual(["Color", "Git"]);
    expect(await titles({ author: "rani", sort: "title", topicId: design })).toEqual(["Color"]);
    expect(await titles({ author: "rani", level: "Beginner" })).toEqual(["Git"]);
    expect(await titles({ author: "rani", search: "git" })).toEqual(["Git"]);
    expect(await titles({ author: "rani", search: "git", topicId: design })).toEqual([]);
    expect(await titles({ author: "okapi", search: "rani" })).toEqual(["Another Rani's git"]);
  });

  test.each(["", "git", "nothing has this"])("a choice shows as many of their courses as it says, with the search %j", async (search) => {
    const counts = await countPublished(search, "rani");
    const amount = (topicId?: number, level?: string) => counts.filter((each) => (!topicId || each.topicId === topicId) && (!level || each.level === level)).reduce((sum, each) => sum + each.courses, 0);
    expect(amount()).toBe({ "": 2, git: 1, "nothing has this": 0 }[search]);
    for (const topicId of [undefined, backend, design]) {
      for (const level of [undefined, ...levels]) expect((await listPublished({ author: "rani", topicId, level, search })).total, `${topicId} ${level}`).toBe(amount(topicId, level));
    }
  });

  test("the pages hold only theirs", async () => {
    await addMany(13, rani);
    expect(await listPublished({ author: "rani", page: 99 })).toMatchObject({ total: 15, page: 2, pageCount: 2 });
  });

  test.each(["", "nobody", "rani@example.com", "Rani", "ran%", "rani\0", "' or 1=1 --"])("%j names nobody, so nothing comes out", async (author) => {
    for (const search of ["", "git"]) {
      expect(await listPublished({ author, search })).toMatchObject({ total: 0, courses: [] });
      expect(await countPublished(search, author)).toEqual([]);
    }
    expect(await publishedAuthor(author)).toBeUndefined();
  });

  test("a card names its author for the address, and no email address comes out", async () => {
    const found = [await listPublished(), await catalogFront(), await publishedAuthor("rani"), await listPublished({ search: "git" })];
    expect(Object.fromEntries((await listPublished()).courses.map((course) => [course.title, course.authorId]))).toEqual({ Git: "rani", Color: "rani", "Another Rani's git": "okapi", "Nobody's git": null });
    expect((await catalogFront()).front?.authorId).toBe("rani");
    expect(JSON.stringify(found)).not.toContain("@");
  });

  test("an author is named as on their newest published course", async () => {
    await add({ authorId: "rani", authorName: "Unseen", status: "draft", publishedAt: null });
    expect(await publishedAuthor("rani")).toEqual({ id: "rani", name: "Rani" });
  });

  for (const status of ["draft", "unpublished", "taken off"] as const) {
    test(`a member whose only course is ${status} has nothing to show`, async () => {
      await db.insert(members).values({ id: "sari", name: "Sari", email: "sari@example.com" });
      const kept = status === "taken off" ? { status: "unpublished" as const, takenOffAt: new Date() } : { status };
      for (const authorId of ["sari", "rani"]) await add({ ...kept, authorId, authorName: "Sari", title: "Zebra git", publishedAt: new Date("2026-12-01"), chapters: [["One", "Gallop"]] });
      expect(await publishedAuthor("sari")).toBeUndefined();
      for (const search of ["", "zebra", "gallop", "git"]) {
        expect(await listPublished({ author: "sari", search })).toMatchObject({ total: 0, courses: [] });
        expect(await countPublished(search, "sari")).toEqual([]);
        expect(JSON.stringify(await listPublished({ author: "rani", search }))).not.toMatch(/zebra|gallop|sari/i);
      }
      expect(await publishedAuthor("rani")).toEqual({ id: "rani", name: "Rani" });
    });
  }
});

describe("the lesson a search matched", () => {
  const matched = async (search: string, asked: Parameters<typeof listPublished>[0] = {}) =>
    Object.fromEntries((await listPublished({ search, ...asked })).courses.map((course) => [course.title, course.lesson && `${course.lesson.number} ${course.lesson.title}`]));

  test("a card gets the lesson, with its number and address as on the lesson's page", async () => {
    const { id, lessonIds } = await add({ chapters: [["Start", "Install it", "Planned", "Your first commit"], ["Empty"], ["End", "Another commit"]] });
    await db.update(lessons).set({ empty: true }).where(eq(lessons.id, lessonIds[1]!));
    const [course] = (await listPublished({ search: "commit" })).courses;
    expect(course?.lesson).toEqual({ id: lessonIds[2], title: "Your first commit", number: 2, href: `/courses/${id}-intro-to-git/${lessonIds[2]}-your-first-commit` });
    expect((await publishedLesson(id, lessonIds[2]!))?.lesson.number).toBe(2);
    expect((await matched("another"))["Intro to Git"]).toBe("3 Another commit");
  });

  test("lessons are counted in the order readers see them, also after they were moved", async () => {
    const { lessonIds } = await add({ chapters: [["Later", "b commit"], ["Sooner", "x", "a commit"]] });
    await db.update(chapters).set({ position: 9 }).where(eq(chapters.title, "Later"));
    await db.update(lessons).set({ position: 9 }).where(eq(lessons.id, lessonIds[1]!));
    expect(await matched("commit")).toEqual({ "Intro to Git": "1 a commit" });
  });

  test("a lesson with a word the card lacks comes before one that only repeats the card", async () => {
    await add({ chapters: [["One", "Install Git", "Branches", "Your first commit"]] });
    expect(await matched("git")).toEqual({ "Intro to Git": "1 Install Git" });
    expect(await matched("git commit")).toEqual({ "Intro to Git": "3 Your first commit" });
    expect(await matched("commit branches")).toEqual({ "Intro to Git": "2 Branches" });
  });

  test("a course found by its card alone names no lesson, and neither does the list without a search", async () => {
    await add({ description: "Save your work", chapters: [["One", "Branches"]] });
    expect(await matched("save work")).toEqual({ "Intro to Git": undefined });
    expect(await matched("")).toEqual({ "Intro to Git": undefined });
  });

  test("each course gets its own lesson, in every order, with filters and on a later page", async () => {
    for (let at = 1; at <= 14; at++) await add({ title: `Course ${at}`, publishedAt: new Date(2026, 0, at), chapters: [["One", `commit ${at}`]] });
    for (const sort of [undefined, "newest", "title", "short"] as const) {
      for (const page of [1, 2, 99]) {
        const found = await matched("commit", { sort, page, topicId: backend, level: "Beginner" });
        expect(Object.keys(found).length, `${sort} ${page}`).toBe(page === 1 ? 12 : 2);
        for (const [title, lesson] of Object.entries(found)) expect(lesson).toBe(`1 commit ${title.split(" ")[1]}`);
      }
    }
  });

  test("a lesson is matched as the search matches: accents typed apart, curved quotes, capitals, signs and parts", async () => {
    await add({ title: "Web", description: "css", chapters: [["One", "Start", "It’s a GRID, café"]] });
    for (const search of ["grid", "it's", "cafe\u0301", "css-grid", "(grid)", "“grid”"]) expect(await matched(search), search).toEqual({ Web: "2 It’s a GRID, café" });
    expect(await matched("c%")).toEqual({});
  });

  for (const status of ["draft", "unpublished", "taken off"] as const) {
    test(`a lesson of a course that is ${status}, or one without text, is never named`, async () => {
      const kept = status === "taken off" ? { status: "unpublished" as const, takenOffAt: new Date() } : { status };
      await add({ ...kept, title: "Zebra commit", chapters: [["One", "Quagga commit"]] });
      const { lessonIds } = await add({ title: "Shown commit", chapters: [["One", "Okapi commit", "A commit", "Falcon notes"]] });
      for (const lesson of [lessonIds[0]!, lessonIds[2]!]) await db.update(lessons).set({ empty: true }).where(eq(lessons.id, lesson));
      for (const search of ["commit", "quagga", "okapi", "falcon", "zebra", "shown commit"]) {
        for (const topicId of [undefined, backend]) {
          const found = await listPublished({ search, topicId });
          expect(JSON.stringify(found), search).not.toMatch(/zebra|quagga|okapi|falcon/i);
          expect(found.courses.map((course) => course.lesson?.title), search).toEqual(found.total ? ["A commit"] : []);
          if (found.total) expect(found.courses[0]?.lesson?.number).toBe(1);
        }
      }
    });
  }
});

describe("more courses", () => {
  const month = (number: number) => new Date(2026, number - 1, 1);
  const more = async (id: number) => (await moreCourses(id))!.courses.map((course) => course.title);

  test("the same topic first, the newest first, then the newest of other topics, never the course itself", async () => {
    const own = await add({ title: "Own", publishedAt: month(12) });
    await add({ title: "Same, old", publishedAt: month(1) });
    await add({ title: "Same, new", publishedAt: month(2) });
    await add({ title: "Other, old", topicId: design, publishedAt: month(3) });
    await add({ title: "Other, new", topicId: design, publishedAt: month(11) });
    await add({ title: "Other, newer than the same", topicId: design, publishedAt: month(10) });
    expect(await more(own.id)).toEqual(["Same, new", "Same, old", "Other, new", "Other, newer than the same"]);
    expect(await moreCourses(own.id)).toMatchObject({ topic: { id: backend, name: "Backend", hidden: false }, inTopic: 3 });
  });

  test("a topic with enough gives only its own, four of them, and says how many it has", async () => {
    const own = await add({ title: "Own", publishedAt: month(12) });
    await addMany(12);
    await add({ title: "Elsewhere", topicId: design, publishedAt: month(11) });
    expect(moreCoursesShown).toBe(4);
    expect(await more(own.id)).toEqual(["Course 12", "Course 11", "Course 10", "Course 9"]);
    expect((await moreCourses(own.id))!.inTopic).toBe(13);
  });

  test("courses published at the same moment keep one order", async () => {
    const own = await add();
    const later = [];
    for (const title of ["One", "Two", "Three"]) later.unshift((await add({ title })).id);
    expect((await moreCourses(own.id))!.courses.map((course) => course.id)).toEqual(later);
  });

  test("a card has what a catalog card has", async () => {
    const own = await add();
    await add({ title: "Card", chapters: [["One", "First"]] });
    expect((await moreCourses(own.id))!.courses).toEqual((await listPublished()).courses.filter((course) => course.id !== own.id));
  });

  test("alone in the catalog there is nothing more, and a hidden topic says so", async () => {
    await db.update(topics).set({ hidden: true }).where(eq(topics.id, backend!));
    const own = await add();
    expect(await moreCourses(own.id)).toEqual({ courses: [], topic: { id: backend, name: "Backend", hidden: true }, inTopic: 1 });
  });

  for (const status of ["draft", "unpublished"] as const) {
    test(`a course that is ${status} is never offered or counted, and has nothing to offer`, async () => {
      const own = await add({ title: "Own" });
      const secret = await add({ title: "Secret", status, publishedAt: month(12) });
      await add({ title: "Secret elsewhere", topicId: design, status, publishedAt: month(12) });
      expect(await moreCourses(own.id)).toMatchObject({ courses: [], inTopic: 1 });
      expect(await moreCourses(secret.id)).toBeUndefined();
    });
  }

  test("a course that isn't there has nothing to offer", async () => {
    await add();
    expect(await moreCourses(999)).toBeUndefined();
  });
});
