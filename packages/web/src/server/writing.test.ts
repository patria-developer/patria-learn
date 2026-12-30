import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { limits } from "../limits";
import { askedInside, useTestDatabase } from "./db/for-tests";
import { chapters, courses, images, lessons, members, topics } from "./db/schema";
import type { Member } from "./permissions";
import { adminCourses, takeOff } from "./admin";
import { catalogFront, countPublished, listPublished, moreCourses, publishedCourse, publishedLesson } from "./courses";
import * as writing from "./writing";
import { createCourse, deleteCourse, myCourse, myCourses, myLesson, publish, saveCourse, saveCover, saveLesson, unpublish, type CourseDetails, type Outline } from "./writing";

let db: Awaited<ReturnType<typeof useTestDatabase>>;
beforeAll(async () => {
  db = await useTestDatabase();
}, 30_000);
beforeEach(async () => {
  await db.execute(sql`truncate topics, courses, chapters, lessons, members, images restart identity cascade`);
  await db.insert(topics).values([
    { name: "Backend", position: 10 },
    { name: "Design", position: 20 },
    { name: "Retired", position: 30, hidden: true },
  ]);
  await db.insert(members).values([ana, budi, sari].map(({ id, name }) => ({ id, name, email: `${id}@example.com` })));
});

const person = (id: string, name: string, isAdmin = false): Member => ({ id, name, image: null, isAdmin });
const ana = person("ana", "Ana");
const budi = person("budi", "Budi");
const sari = person("sari", "Sari", true);
const [backend, design, retired] = [1, 2, 3];

const doc = (...content: unknown[]) => ({ type: "doc", content });
/** How the editor stores a lesson with nothing in it. */
const blank = doc({ type: "paragraph" });
const words = (text: string) => doc({ type: "paragraph", content: [{ type: "text", text }] });
const picture = "0123456789abcdef0123456789abcdef";
const image = (id = picture) => ({ type: "image", attrs: { id, alt: "A cat", width: 2, height: 2 } });

const details: CourseDetails = { title: "Git", description: "Save your work", level: "Beginner", topicId: backend!, cover: "indigo" };

let saves = 0;
const saveId = () => `save-number-${++saves}`;

/** Everything there is, to see that nothing at all changed. */
const everything = async () => ({
  topics: await db.select().from(topics).orderBy(topics.id),
  courses: await db.select().from(courses).orderBy(courses.id),
  chapters: await db.select().from(chapters).orderBy(chapters.id),
  lessons: await db.select().from(lessons).orderBy(lessons.id),
});

type Seeded = { id: number; chapterIds: number[]; lessonIds: number[] };

/** Chapter "One" has "a" (written) and "b" (empty), chapter "Two" has "c" (written). Written straight into the tables. */
async function seed(author: Member | null = ana, values: Partial<typeof courses.$inferInsert> = {}): Promise<Seeded> {
  const [course] = await db
    .insert(courses)
    .values({ title: "Git", description: "Save your work", level: "Beginner", topicId: backend!, authorName: author?.name ?? "Nobody", authorId: author?.id ?? null, ...(values.status && values.status !== "draft" ? { publishedAt: new Date("2020-05-05") } : {}), ...values })
    .returning();
  const seeded: Seeded = { id: course!.id, chapterIds: [], lessonIds: [] };
  for (const [position, [title, ...rest]] of ([["One", "a", "b"], ["Two", "c"]] as const).entries()) {
    const [chapter] = await db.insert(chapters).values({ courseId: course!.id, title, position }).returning();
    seeded.chapterIds.push(chapter!.id);
    for (const [place, name] of rest.entries()) {
      const empty = name === "b";
      const [lesson] = await db.insert(lessons).values({ chapterId: chapter!.id, title: name, position: place, empty, body: empty ? blank : words(`body of ${name}`) }).returning();
      seeded.lessonIds.push(lesson!.id);
    }
  }
  return seeded;
}

/** The outline a page holds: what the server has now. */
async function outlineNow(id: number, member = ana): Promise<Outline> {
  return (await myCourse(member, id))!.outline.map((chapter) => ({ id: chapter.id, title: chapter.title, lessons: chapter.lessons.map(({ id, title }) => ({ id, title })) }));
}
/** A save of the course page as it would leave the browser, with anything changed that a test wants. */
async function coursePage(id: number, change: Partial<Parameters<typeof saveCourse>[2]> = {}, member = ana) {
  const now = (await myCourse(member, id))!;
  return { details: now.details as CourseDetails, outline: await outlineNow(id, member), revision: now.revision, save: saveId(), by: "hand" as const, ...change };
}
const save = async (id: number, change: Partial<Parameters<typeof saveCourse>[2]> = {}) => saveCourse(ana, id, await coursePage(id, change));
const page = (change: Partial<Parameters<typeof saveLesson>[3]> = {}) => ({ title: "a", body: words("new words"), revision: 0, save: saveId(), by: "hand" as const, ...change });

const courseRow = async (id: number) => (await db.select().from(courses).where(eq(courses.id, id)))[0]!;
const lessonRow = async (id: number) => (await db.select().from(lessons).where(eq(lessons.id, id)))[0];
/** The outline as titles. */
const shape = async (id: number) => (await myCourse(ana, id))!.outline.map((chapter) => [chapter.title, ...chapter.lessons.map((lesson) => lesson.title)]);

const gone = { ok: false, why: "gone" };
const invalid = { ok: false, why: "invalid" };

describe("someone else's course", () => {
  type Call = (who: Member, course: Seeded, lastSave: string) => Promise<unknown>;
  const input = (course: Seeded, id: string) => ({
    details: { ...details, title: "Taken over" },
    outline: [{ id: course.chapterIds[0]!, title: "Mine now", lessons: [{ id: course.lessonIds[0]!, title: "x" }] }],
    revision: 0,
    save: id,
    by: "hand" as const,
  });
  const calls: Record<string, Call> = {
    myCourse: (who, course) => myCourse(who, course.id),
    myLesson: (who, course) => myLesson(who, course.id, course.lessonIds[0]!),
    saveCourse: (who, course) => saveCourse(who, course.id, input(course, saveId())),
    "saveCourse with the author's last save id": (who, course, last) => saveCourse(who, course.id, input(course, last)),
    saveLesson: (who, course) => saveLesson(who, course.id, course.lessonIds[0]!, page()),
    "saveLesson with the author's last save id": (who, course, last) => saveLesson(who, course.id, course.lessonIds[0]!, page({ save: last })),
    saveCover: (who, course) => saveCover(who, course.id, { cover: "sky", picture: null, revision: 0, save: saveId(), by: "hand" }),
    "saveCover with the author's last save id": (who, course, last) => saveCover(who, course.id, { cover: "sky", picture: null, revision: 0, save: last, by: "hand" }),
    publish: (who, course) => publish(who, course.id),
    unpublish: (who, course) => unpublish(who, course.id),
    deleteCourse: (who, course) => deleteCourse(who, course.id),
  };

  test("every function of writing.ts is in these tables", () => {
    const listed = new Set([...Object.keys(calls).map((name) => name.split(" ")[0]), "createCourse", "myCourses"]);
    const there = Object.entries(writing).filter(([, value]) => typeof value === "function").map(([name]) => name);
    expect([...listed].sort()).toEqual(there.sort());
  });

  const states = {
    draft: {},
    published: { status: "published" },
    unpublished: { status: "unpublished" },
    "taken off": { status: "unpublished", takenOffAt: new Date("2026-01-01") },
  } satisfies Record<string, Partial<typeof courses.$inferInsert>>;
  const strangers = { "another member": [ana, budi], "an admin": [ana, sari], "a member, on a course without an author": [null, budi], "an admin, on a course without an author": [null, sari], "its old writer, on a course without an author": [null, ana] } as const;

  for (const [stranger, [author, who]] of Object.entries(strangers)) {
    describe(stranger, () => {
      for (const [name, call] of Object.entries(calls)) {
        test.each(Object.keys(states) as (keyof typeof states)[])(`${name} on a %s course says it's gone and changes nothing`, async (state) => {
          const course = await seed(author, { ...states[state], lastSave: "the-last-save" });
          await db.update(lessons).set({ lastSave: "the-last-save" });
          // Another course of the one who asks, so an answer can't come from having none.
          await seed(who);
          const before = await everything();
          const answer = await call(who, course, "the-last-save");
          expect(answer).toEqual(name.startsWith("my") ? undefined : gone);
          expect(await everything()).toEqual(before);
        });
      }
    });
  }

  test.each(Object.entries(calls))("%s does work for the author, so the refusals above mean something", async (_, call) => {
    const course = await seed(ana, { lastSave: "the-last-save" });
    const answer = await call(ana, course, "the-last-save");
    expect(answer).toBeDefined();
    expect(answer).not.toMatchObject({ ok: false });
  });

  test.each(Object.entries(calls))("%s on a course that never existed is gone too", async (name, call) => {
    await seed();
    const before = await everything();
    expect(await call(ana, { id: 999, chapterIds: [1], lessonIds: [1] }, "the-last-save")).toEqual(name.startsWith("my") ? undefined : gone);
    expect(await everything()).toEqual(before);
  });

  test("my courses are only mine, also for an admin", async () => {
    await seed(ana);
    await seed(null);
    const theirs = await seed(budi);
    expect((await myCourses(budi)).map((course) => course.id)).toEqual([theirs.id]);
    expect(await myCourses(sari)).toEqual([]);
  });
});

describe("myCourses, myCourse and myLesson", () => {
  // Also what a page can't send through `idFrom`: text, halves, and numbers too big for the database.
  test.each([0, -1, undefined, NaN, 1.5, "x" as never, 2_147_483_648])("an id of %j finds nothing", async (id) => {
    const course = await seed();
    expect(await myCourse(ana, id as number)).toBeUndefined();
    expect(await myLesson(ana, id as number, course.lessonIds[0]!)).toBeUndefined();
    expect(await myLesson(ana, course.id, id as number)).toBeUndefined();
  });

  test("the last changed course is first, with its state", async () => {
    const old = await seed(ana, { title: "Old", updatedAt: new Date("2026-01-01") });
    const taken = await seed(ana, { title: "Taken", status: "unpublished", takenOffAt: new Date("2026-02-01"), updatedAt: new Date("2026-03-01") });
    const same = await seed(ana, { title: "Same time, made later", status: "published", updatedAt: new Date("2026-03-01") });
    expect(await myCourses(ana)).toEqual([
      { id: same.id, title: "Same time, made later", status: "published", takenOff: false, updatedAt: new Date("2026-03-01"), cover: "indigo", picture: null },
      { id: taken.id, title: "Taken", status: "unpublished", takenOff: true, updatedAt: new Date("2026-03-01"), cover: "indigo", picture: null },
      { id: old.id, title: "Old", status: "draft", takenOff: false, updatedAt: new Date("2026-01-01"), cover: "indigo", picture: null },
    ]);
  });

  test("a course comes with its details, outline, revision and what is missing", async () => {
    const course = await seed(ana, { description: "", revision: 4 });
    const [one, two] = course.chapterIds;
    const [a, b, c] = course.lessonIds;
    expect(await myCourse(ana, course.id)).toEqual({
      id: course.id,
      details: { title: "Git", description: "", level: "Beginner", topicId: backend, cover: "indigo", outcomes: [], prerequisites: "" },
      picture: null,
      outline: [
        { id: one, title: "One", lessons: [{ id: a, title: "a", empty: false }, { id: b, title: "b", empty: true }] },
        { id: two, title: "Two", lessons: [{ id: c, title: "c", empty: false }] },
      ],
      revision: 4,
      missing: { description: true, lesson: false },
      status: "draft",
      takenOff: false,
    });
  });

  test("a chapter without lessons is in the outline, and a lesson of another course doesn't count as written", async () => {
    await seed();
    const [course] = await db.insert(courses).values({ title: "Bare", level: "Beginner", topicId: backend!, authorName: "Ana", authorId: ana.id }).returning();
    const [chapter] = await db.insert(chapters).values({ courseId: course!.id, title: "Alone", position: 0 }).returning();
    expect(await myCourse(ana, course!.id)).toMatchObject({ outline: [{ id: chapter!.id, title: "Alone", lessons: [] }], missing: { description: true, lesson: true } });
  });

  test("a lesson comes with its course's state", async () => {
    const course = await seed(ana, { status: "unpublished", takenOffAt: new Date() });
    expect(await myLesson(ana, course.id, course.lessonIds[0]!)).toEqual({
      course: { id: course.id, title: "Git", status: "unpublished", takenOff: true },
      lesson: { id: course.lessonIds[0], title: "a", body: words("body of a"), revision: 0 },
    });
  });

  test("a lesson of another course, mine or not, is undefined", async () => {
    const mine = await seed();
    const other = await seed();
    const theirs = await seed(budi);
    for (const lesson of [other.lessonIds[0]!, theirs.lessonIds[0]!, 999]) expect(await myLesson(ana, mine.id, lesson)).toBeUndefined();
  });
});

describe("createCourse", () => {
  const made = async (input: Partial<Record<keyof CourseDetails, unknown>>, who = ana) => createCourse(who, { ...details, ...input } as CourseDetails);

  test("makes a draft of this member, with their name", async () => {
    const answer = await made({});
    expect(answer).toEqual({ ok: true, course: { id: 1, title: "Git" } });
    expect(await courseRow(1)).toMatchObject({ ...details, authorId: ana.id, authorName: "Ana", status: "draft", publishedAt: null, takenOffAt: null, revision: 0 });
  });

  test("takes nothing but the details", async () => {
    await made({ status: "published", authorId: budi.id, authorName: "Someone", publishedAt: new Date(), id: 77 } as never);
    expect(await courseRow(1)).toMatchObject({ authorId: ana.id, authorName: "Ana", status: "draft", publishedAt: null });
  });

  test.each([
    ["title", "  Git \n\t basics\0 ", "Git basics"],
    ["title", "t".repeat(120), "t".repeat(120)],
    ["title", "half \ud83d emoji", "half emoji"],
    ["title", "مرحبا <script>alert(1)</script>", "مرحبا <script>alert(1)</script>"],
    ["description", "d".repeat(500), "d".repeat(500)],
    ["description", "", ""],
    ["description", " one\ntwo ", "one two"],
  ])("stores a %s of %j cleaned", async (field, given, stored) => {
    expect(await made({ [field]: given })).toMatchObject({ ok: true });
    expect(await courseRow(1)).toMatchObject({ [field]: stored });
  });

  test.each([
    ["title", ""], ["title", "   "], ["title", "\0\ud83d"], ["title", "t".repeat(121)], ["title", 5], ["title", undefined],
    ["description", "d".repeat(501)], ["description", null],
    ["level", "Expert"], ["level", "beginner"],
    ["cover", "plaid"], ["cover", ""],
    ["topicId", retired], ["topicId", 999], ["topicId", 0], ["topicId", -1], ["topicId", 1.5], ["topicId", "1"], ["topicId", 2_147_483_648],
  ])("refuses a %s of %j", async (field, value) => {
    expect(await made({ [field]: value })).toEqual(invalid);
    expect((await everything()).courses).toEqual([]);
  });

  test.each([null, undefined, "x", 3])("refuses %j instead of details", async (input) => {
    expect(await createCourse(ana, input as never)).toEqual(invalid);
  });

  test("a member can have 50 courses, and others' don't count", async () => {
    const many = (author: Member, amount: number) => db.insert(courses).values(Array.from({ length: amount }, () => ({ title: "x", level: "Beginner" as const, topicId: backend!, authorName: author.name, authorId: author.id })));
    await many(budi, limits.coursesPerMember);
    await many(ana, limits.coursesPerMember - 1);
    expect(await made({})).toMatchObject({ ok: true });
    const before = await everything();
    expect(await made({})).toEqual({ ok: false, why: "too-many" });
    expect(await everything()).toEqual(before);
  });
});

describe("saveCourse", () => {
  test("keeps every id when nothing is added or left out", async () => {
    const course = await seed();
    const before = await everything();
    const answer = await save(course.id, { details: { ...details, title: "Git 2" } });
    expect(answer).toMatchObject({ ok: true, revision: 1 });
    const after = await everything();
    expect(after.chapters).toEqual(before.chapters);
    expect(after.lessons).toEqual(before.lessons);
    expect(after.courses[0]).toMatchObject({ title: "Git 2", revision: 1 });
  });

  test("saves the details, cleaned, and the time", async () => {
    const course = await seed(ana, { updatedAt: new Date("2020-01-01") });
    await save(course.id, { details: { title: " New\0 name ", description: " About\nit ", level: "Advanced", topicId: design!, cover: "sky" } });
    const row = await courseRow(course.id);
    expect(row).toMatchObject({ title: "New name", description: "About it", level: "Advanced", topicId: design, cover: "sky", status: "draft", authorId: ana.id });
    expect(row.updatedAt.getTime()).toBeGreaterThan(new Date("2026-01-01").getTime());
  });

  test("takes nothing but the details", async () => {
    const course = await seed(ana, { takenOffAt: new Date("2026-01-01"), status: "unpublished" });
    const sneaked = { ...details, status: "published", takenOffAt: null, authorId: budi.id, authorName: "Budi", publishedAt: new Date(), revision: 99 };
    expect(await save(course.id, { details: sneaked })).toMatchObject({ ok: true, revision: 1 });
    expect(await courseRow(course.id)).toMatchObject({ status: "unpublished", takenOffAt: new Date("2026-01-01"), authorId: ana.id, authorName: "Ana", publishedAt: new Date("2020-05-05"), revision: 1 });
  });

  test("saves what readers will learn and need first, tidied, and takes them away again", async () => {
    const course = await seed();
    await save(course.id, { details: { ...details, outcomes: ["- Make a commit ", "", "Undo\0 it"], prerequisites: " A computer\nof your own " } });
    expect(await courseRow(course.id)).toMatchObject({ outcomes: ["Make a commit", "Undo it"], prerequisites: "A computer of your own" });
    await save(course.id, { details: { ...details, outcomes: [], prerequisites: "" } });
    expect(await courseRow(course.id)).toMatchObject({ outcomes: [], prerequisites: "" });
  });

  test("a page from before the site knew them saves without them, and the course keeps what it has", async () => {
    const theirs = { outcomes: ["Make a commit"], prerequisites: "A computer" };
    const course = await seed(ana, theirs);
    expect(await save(course.id, { details: { ...details, title: "Renamed" } })).toMatchObject({ ok: true });
    expect(await courseRow(course.id)).toMatchObject({ title: "Renamed", ...theirs });
  });

  test("what readers will learn and need first has limits, and nothing is saved over them", async () => {
    const course = await seed();
    const most = { outcomes: Array.from({ length: limits.outcomes }, () => "x".repeat(limits.outcome)), prerequisites: "y".repeat(limits.prerequisites) };
    for (const wrong of [
      { outcomes: [...most.outcomes, "one more"] },
      { outcomes: ["x".repeat(limits.outcome + 1)] },
      { outcomes: "Make a commit" },
      { outcomes: [5] },
      { outcomes: null },
      { prerequisites: "y".repeat(limits.prerequisites + 1) },
      { prerequisites: ["A computer"] },
    ]) {
      expect(await save(course.id, { details: { ...details, title: "Not saved", ...wrong } as CourseDetails }), JSON.stringify(wrong).slice(0, 60)).toEqual(invalid);
    }
    expect(await courseRow(course.id)).toMatchObject({ title: "Git", outcomes: [], prerequisites: "" });
    expect(await save(course.id, { details: { ...details, ...most } })).toMatchObject({ ok: true });
    expect(await courseRow(course.id)).toMatchObject(most);
  });

  test("renames and reorders chapters and lessons, which keep their numbers", async () => {
    const course = await seed();
    const [one, two] = course.chapterIds;
    const [a, b, c] = course.lessonIds;
    const outline = [
      { id: two, title: "Second is first", lessons: [{ id: c, title: "c" }] },
      { id: one, title: "One", lessons: [{ id: b, title: "B" }, { id: a, title: "a" }] },
    ];
    expect(await save(course.id, { outline })).toEqual({
      ok: true,
      revision: 1,
      outline: [
        { id: two, title: "Second is first", lessons: [{ id: c, title: "c", empty: false }] },
        { id: one, title: "One", lessons: [{ id: b, title: "B", empty: true }, { id: a, title: "a", empty: false }] },
      ],
    });
    expect(await shape(course.id)).toEqual([["Second is first", "c"], ["One", "B", "a"]]);
  });

  test("moving a lesson out of a chapter that is deleted in the same save keeps the lesson and its text", async () => {
    for (const into of ["an old chapter", "a new chapter"]) {
      const course = await seed();
      const [one, two] = course.chapterIds;
      const [a, , c] = course.lessonIds;
      const before = await lessonRow(c!);
      const moved = { id: c, title: "c" };
      const outline = into === "an old chapter" ? [{ id: one, title: "One", lessons: [moved] }] : [{ title: "Fresh", lessons: [moved] }];
      expect(await save(course.id, { outline })).toMatchObject({ ok: true });
      const after = await lessonRow(c!);
      expect(after, into).toMatchObject({ body: before!.body, empty: false, revision: before!.revision });
      expect(after!.chapterId).not.toBe(two);
      expect(await lessonRow(a!)).toBeUndefined();
      expect((await db.select().from(chapters).where(eq(chapters.id, two!)))).toEqual([]);
    }
  });

  test("a lesson that moves to another chapter and keeps its place is moved", async () => {
    const course = await seed();
    const [one, two] = course.chapterIds;
    const [a, b, c] = course.lessonIds;
    await save(course.id, { outline: [{ id: one, title: "One", lessons: [{ id: c, title: "c" }, { id: b, title: "b" }] }, { id: two, title: "Two", lessons: [{ id: a, title: "a" }] }] });
    expect(await shape(course.id)).toEqual([["One", "c", "b"], ["Two", "a"]]);
  });

  test("new chapters and lessons get numbers, in the order they were sent", async () => {
    const course = await seed();
    const [first, ...rest] = await outlineNow(course.id);
    const outline = [{ title: "Before", lessons: [{ title: "n1" }, { title: " n2\0 " }] }, first!, { title: "Between", lessons: [] }, ...rest];
    outline[1] = { ...first!, lessons: [{ title: "n0" }, ...first!.lessons] };
    const answer = await save(course.id, { outline });
    expect(answer.ok && answer.outline.map((chapter) => [chapter.title, ...chapter.lessons.map((lesson) => lesson.title)])).toEqual([["Before", "n1", "n2"], ["One", "n0", "a", "b"], ["Between"], ["Two", "c"]]);
    expect(await shape(course.id)).toEqual([["Before", "n1", "n2"], ["One", "n0", "a", "b"], ["Between"], ["Two", "c"]]);
    if (!answer.ok) return;
    expect(answer.outline).toEqual((await myCourse(ana, course.id))!.outline);
    const fresh = answer.outline[0]!.lessons;
    expect(fresh[0]!.id).toBeLessThan(fresh[1]!.id);
    expect(fresh.every((lesson) => lesson.empty)).toBe(true);
    expect(await lessonRow(fresh[0]!.id)).toMatchObject({ empty: true, revision: 0, images: [] });
    expect(answer.outline.flatMap((chapter) => chapter.lessons).filter((lesson) => course.lessonIds.includes(lesson.id))).toHaveLength(3);
  });

  // Spec §4, Editor: the editor refuses a document without blocks, so such a lesson would open read-only for good.
  test("a new lesson is stored as one empty paragraph", async () => {
    const course = await seed();
    const answer = await save(course.id, { outline: [{ title: "Fresh", lessons: [{ title: "n" }] }] });
    const id = answer.ok ? answer.outline[0]!.lessons[0]!.id : 0;
    expect((await lessonRow(id))!.body).toEqual(blank);
  });

  test("what is left out is deleted", async () => {
    const course = await seed();
    const other = await seed();
    const [one] = course.chapterIds;
    const [a] = course.lessonIds;
    await save(course.id, { outline: [{ id: one, title: "One", lessons: [{ id: a, title: "a" }] }] });
    const now = await everything();
    expect(now.chapters.map((chapter) => chapter.id)).toEqual([one, ...other.chapterIds]);
    expect(now.lessons.map((lesson) => lesson.id)).toEqual([a, ...other.lessonIds]);
    await save(course.id, { outline: [] });
    expect((await everything()).chapters.map((chapter) => chapter.id)).toEqual(other.chapterIds);
  });

  test("renaming a chapter where it is changes its title, and nothing else", async () => {
    const course = await seed();
    const outline = await outlineNow(course.id);
    outline[1]!.title = "The second one";
    const before = await everything();
    await save(course.id, { outline });
    const after = await everything();
    expect(after.chapters).toEqual(before.chapters.map((chapter) => (chapter.id === outline[1]!.id ? { ...chapter, title: "The second one" } : chapter)));
    expect(after.lessons).toEqual(before.lessons);
  });

  test("renaming a lesson on the course page tells its open page, moving it doesn't", async () => {
    const course = await seed();
    const [one, two] = course.chapterIds;
    const [a, b, c] = course.lessonIds;
    await save(course.id, { outline: [{ id: one, title: "Renamed chapter", lessons: [{ id: b, title: "b" }, { id: a, title: "A" }] }, { id: two, title: "Two", lessons: [{ id: c, title: "c" }] }] });
    expect([(await lessonRow(a!))!.revision, (await lessonRow(b!))!.revision, (await lessonRow(c!))!.revision]).toEqual([1, 0, 0]);
  });

  test("the same save again changes nothing and gives the same outline", async () => {
    const course = await seed();
    const input = await coursePage(course.id, { outline: [{ title: "Fresh", lessons: [{ title: "n" }] }] });
    const first = await saveCourse(ana, course.id, input);
    const before = await everything();
    // The page didn't get the answer, so it has the old revision and no new numbers.
    for (const again of [input, { ...input, outline: [], details: { ...details, title: "Other" } }]) {
      expect(await saveCourse(ana, course.id, again)).toEqual(first);
    }
    // A page never sends the same save with another revision. If one does, it isn't told "saved".
    expect(await saveCourse(ana, course.id, { ...input, revision: 99 })).toEqual({ ok: false, why: "changed" });
    expect(await everything()).toEqual(before);
  });

  test("the same save of a course that was published since is still saved, also by itself", async () => {
    const course = await seed();
    const input = await coursePage(course.id, { by: "itself" });
    const first = await saveCourse(ana, course.id, input);
    await publish(ana, course.id);
    expect(await saveCourse(ana, course.id, input)).toEqual(first);
  });

  test("a save id of one course doesn't count for another", async () => {
    const one = await seed();
    const two = await seed();
    await save(one.id, { save: "the-same-id" });
    expect(await save(two.id, { save: "the-same-id", details: { ...details, title: "Two" } })).toMatchObject({ ok: true, revision: 1 });
    expect((await courseRow(two.id)).title).toBe("Two");
  });

  test.each([[2, "an old one"], [4, "one from the future"]])("revision %i, %s, is 'changed' and nothing is written", async (revision) => {
    const course = await seed(ana, { revision: 3 });
    const input = await coursePage(course.id, { revision, details: { ...details, title: "Over" }, outline: [] });
    const before = await everything();
    expect(await saveCourse(ana, course.id, input)).toEqual({ ok: false, why: "changed" });
    expect(await everything()).toEqual(before);
  });

  test.each([
    { revision: -1 }, { revision: "0" }, { revision: "x" }, { revision: 1.5 }, { revision: undefined },
    { save: "1234567" }, { save: "s".repeat(65) }, { save: 12345678 }, { save: undefined },
    { by: "other" }, { by: undefined },
  ])("%o is refused", async (wrong) => {
    const course = await seed();
    const input = await coursePage(course.id, { details: { ...details, title: "Over" } });
    const before = await everything();
    expect(await saveCourse(ana, course.id, { ...input, ...(wrong as object) })).toEqual(invalid);
    expect(await everything()).toEqual(before);
  });

  test.each(["12345678", "s".repeat(64)])("a save id of %s fits", async (id) => {
    const course = await seed();
    expect(await save(course.id, { save: id })).toMatchObject({ ok: true });
  });

  test.each(["1", 0, -1, 1.5, NaN, null, undefined, 2_147_483_648])("a course id of %j is gone", async (id) => {
    await seed();
    const input = await coursePage(1);
    const before = await everything();
    expect(await saveCourse(ana, id as number, input)).toEqual(gone);
    expect(await publish(ana, id as number)).toEqual(gone);
    expect(await unpublish(ana, id as number)).toEqual(gone);
    expect(await deleteCourse(ana, id as number)).toEqual(gone);
    expect(await saveLesson(ana, id as number, 1, page())).toEqual(gone);
    expect(await everything()).toEqual(before);
  });

  test.each([
    ["no title", { details: { ...details, title: "  " } }],
    ["a long title", { details: { ...details, title: "t".repeat(121) } }],
    ["a long description", { details: { ...details, description: "d".repeat(501) } }],
    ["an unknown level", { details: { ...details, level: "Expert" } }],
    ["an unknown cover", { details: { ...details, cover: "plaid" } }],
    ["a hidden topic", { details: { ...details, topicId: retired! } }],
    ["a topic that isn't there", { details: { ...details, topicId: 999 } }],
    ["no details", { details: undefined }],
    ["no outline", { outline: undefined }],
    ["an outline that is no list", { outline: {} }],
    ["a chapter without title", { outline: [{ title: " \0 ", lessons: [] }] }],
    ["a long chapter title", { outline: [{ title: "t".repeat(121), lessons: [] }] }],
    ["a chapter without lessons list", { outline: [{ title: "x" }] }],
    ["a lesson without title", { outline: [{ title: "x", lessons: [{ title: "" }] }] }],
    ["a long lesson title", { outline: [{ title: "x", lessons: [{ title: "t".repeat(121) }] }] }],
    ["31 chapters", { outline: Array.from({ length: 31 }, () => ({ title: "x", lessons: [] })) }],
    ["101 lessons", { outline: Array.from({ length: 2 }, (_, i) => ({ title: "x", lessons: Array.from({ length: 50 + i }, () => ({ title: "y" })) })) }],
  ])("%s is refused, and nothing changes", async (_, wrong) => {
    const course = await seed();
    const input = await coursePage(course.id);
    const before = await everything();
    expect(await saveCourse(ana, course.id, { ...input, ...(wrong as object) })).toEqual(invalid);
    expect(await everything()).toEqual(before);
  });

  test.each([0, -1, 1.5, "1", null, 2_147_483_648])("a chapter or lesson id of %j is refused", async (id) => {
    const course = await seed();
    const before = await everything();
    expect(await save(course.id, { outline: [{ id: id as number, title: "x", lessons: [] }] })).toEqual(invalid);
    expect(await save(course.id, { outline: [{ title: "x", lessons: [{ id: id as number, title: "y" }] }] })).toEqual(invalid);
    expect(await everything()).toEqual(before);
  });

  test("30 chapters and 100 lessons fit, with titles of 120 letters", async () => {
    const course = await seed();
    const outline = Array.from({ length: 30 }, (_, i) => ({ title: "t".repeat(120), lessons: Array.from({ length: i < 10 ? 10 : 0 }, () => ({ title: "l".repeat(120) })) }));
    expect(await save(course.id, { outline })).toMatchObject({ ok: true });
    expect((await shape(course.id)).flat()).toHaveLength(130);
  });

  describe("ids that don't belong here", () => {
    type Ids = { mine: Seeded; second: Seeded; theirs: Seeded };
    const chapter = (id: number | undefined, ...ids: (number | undefined)[]) => ({ id, title: "x", lessons: ids.map((lesson) => ({ id: lesson, title: "y" })) });
    test.each<[string, (ids: Ids) => Outline]>([
      ["someone else's lesson", ({ mine, theirs }) => [chapter(mine.chapterIds[0], theirs.lessonIds[0])]],
      ["someone else's lesson in a new chapter", ({ theirs }) => [chapter(undefined, theirs.lessonIds[0])]],
      ["someone else's chapter", ({ theirs }) => [chapter(theirs.chapterIds[0])]],
      ["a lesson of my other course", ({ mine, second }) => [chapter(mine.chapterIds[0], second.lessonIds[0])]],
      ["a chapter of my other course", ({ second }) => [chapter(second.chapterIds[0])]],
      ["a lesson that isn't there", ({ mine }) => [chapter(mine.chapterIds[0], 999)]],
      ["a chapter that isn't there", () => [chapter(999)]],
      ["a chapter twice", ({ mine }) => [chapter(mine.chapterIds[0]), chapter(mine.chapterIds[0])]],
      ["a lesson twice in a chapter", ({ mine }) => [chapter(mine.chapterIds[0], mine.lessonIds[0], mine.lessonIds[0])]],
      ["a lesson twice in two chapters", ({ mine }) => [chapter(mine.chapterIds[0], mine.lessonIds[0]), chapter(undefined, mine.lessonIds[0])]],
      // What is right comes first, so a save that checks as it goes would already have written it.
      ["a good chapter before a bad one", ({ mine, theirs }) => [chapter(undefined, undefined), chapter(mine.chapterIds[0], mine.lessonIds[0]), chapter(theirs.chapterIds[0])]],
    ])("%s", async (_, outline) => {
      const ids = { mine: await seed(), second: await seed(), theirs: await seed(budi) };
      const before = await everything();
      expect(await save(ids.mine.id, { outline: outline(ids), details: { ...details, title: "Over" } })).toEqual(invalid);
      expect(await everything()).toEqual(before);
    });
  });

  test("a course keeps the hidden topic it has, and can't go back to it after leaving", async () => {
    const course = await seed(ana, { topicId: retired! });
    expect(await save(course.id, { details: { ...details, topicId: retired! } })).toMatchObject({ ok: true });
    expect(await save(course.id, { details: { ...details, topicId: backend! } })).toMatchObject({ ok: true });
    expect(await save(course.id, { details: { ...details, topicId: retired! } })).toEqual(invalid);
  });

  test("a published course is only saved by hand", async () => {
    const course = await seed(ana, { status: "published" });
    const input = await coursePage(course.id, { by: "itself", details: { ...details, title: "Over" } });
    const before = await everything();
    expect(await saveCourse(ana, course.id, input)).toEqual({ ok: false, why: "published" });
    expect(await everything()).toEqual(before);
    expect(await saveCourse(ana, course.id, { ...input, by: "hand" })).toMatchObject({ ok: true });
  });

  test.each([{}, { status: "unpublished" as const }, { status: "unpublished" as const, takenOffAt: new Date() }])("a course that isn't published saves by itself: %o", async (state) => {
    const course = await seed(ana, state);
    expect(await save(course.id, { by: "itself" })).toMatchObject({ ok: true });
  });

  test.each<[string, (course: Seeded) => object]>([
    ["no description", () => ({ details: { ...details, description: "  " } })],
    ["no lessons left", () => ({ outline: [] })],
    ["only the empty lesson left", (course) => ({ outline: [{ id: course.chapterIds[0], title: "One", lessons: [{ id: course.lessonIds[1], title: "b" }] }] })],
    ["only new lessons", () => ({ outline: [{ title: "Fresh", lessons: [{ title: "n" }] }] })],
  ])("a published course can't be left with %s, and all is as before", async (_, wrong) => {
    const course = await seed(ana, { status: "published" });
    const input = await coursePage(course.id, wrong(course));
    const before = await everything();
    expect(await saveCourse(ana, course.id, input)).toEqual({ ok: false, why: "nothing-to-read" });
    expect(await everything()).toEqual(before);
  });

  test("a draft can be left with nothing", async () => {
    const course = await seed();
    expect(await save(course.id, { outline: [], details: { ...details, description: "" } })).toMatchObject({ ok: true });
  });

  // PGlite has one connection and runs one transaction after the other. This shows that the second one looks at the
  // revision again, not that the row lock holds on a real server.
  test("of two saves started at the same moment with the same revision, one wins", async () => {
    const course = await seed();
    const one = await coursePage(course.id, { details: { ...details, title: "One" } });
    const two = { ...one, save: saveId(), details: { ...details, title: "Two" } };
    const answers = await Promise.all([saveCourse(ana, course.id, one), saveCourse(ana, course.id, two)]);
    expect(answers.map((answer) => answer.ok).sort()).toEqual([false, true]);
    expect(answers.find((answer) => !answer.ok)).toEqual({ ok: false, why: "changed" });
    expect(await courseRow(course.id)).toMatchObject({ title: answers[0]!.ok ? "One" : "Two", revision: 1 });
  });
});

describe("saveLesson", () => {
  const first = async (values: Partial<typeof courses.$inferInsert> = {}) => {
    const course = await seed(ana, { updatedAt: new Date("2020-01-01"), ...values });
    const write = (change: Partial<Parameters<typeof saveLesson>[3]> = {}, lesson = course.lessonIds[0]!) => saveLesson(ana, course.id, lesson, page(change));
    return { course, a: course.lessonIds[0]!, write };
  };

  test("saves the title and the text, and the time of the course", async () => {
    const { course, a, write } = await first();
    expect(await write({ title: " New\n title\0 ", body: words("fresh") })).toEqual({ ok: true, revision: 1 });
    expect(await lessonRow(a)).toMatchObject({ title: "New title", body: words("fresh"), revision: 1, empty: false });
    expect((await courseRow(course.id)).updatedAt.getTime()).toBeGreaterThan(new Date("2026-01-01").getTime());
    expect(await lessonRow(course.lessonIds[2]!)).toMatchObject({ title: "c", revision: 0 });
  });

  test("a new title moves the course's revision", async () => {
    const { course, write } = await first();
    await write({ title: "Other" });
    expect((await courseRow(course.id)).revision).toBe(1);
  });

  test.each(["a", "  a\n"])("a new text under the title %j doesn't", async (title) => {
    const { course, write } = await first();
    await write({ title, body: words("changed") });
    expect((await courseRow(course.id)).revision).toBe(0);
  });

  test("an open course page can't put an old lesson title back", async () => {
    const { course, write } = await first();
    const open = await coursePage(course.id);
    await write({ title: "Renamed" });
    expect(await saveCourse(ana, course.id, open)).toEqual({ ok: false, why: "changed" });
  });

  test("an open lesson page can't put an old lesson title back", async () => {
    const { course, write } = await first();
    const outline = await outlineNow(course.id);
    outline[0]!.lessons[0]!.title = "Renamed";
    await save(course.id, { outline });
    expect(await write({ title: "a", revision: 0 })).toEqual({ ok: false, why: "changed" });
  });

  const other = "ffffffffffffffffffffffffffffffff";
  test.each<[string, unknown, boolean, string[]]>([
    ["no blocks", doc(), true, []],
    
    ["an empty paragraph", doc({ type: "paragraph" }), true, []],
    ["only spaces", words("  \n "), true, []],
    ["words", words("x"), false, []],
    ["a picture alone", doc(image()), false, [picture]],
    ["a video alone", doc({ type: "youtube", attrs: { videoId: "dQw4w9WgXcQ" } }), false, []],
    ["two pictures, one twice", doc(image(), { type: "callout", content: [image(other)] }, image()), false, [picture, other]],
  ])("a text with %s sets empty and images", async (_, body, empty, images) => {
    const { a, write } = await first();
    expect(await write({ body })).toMatchObject({ ok: true });
    expect(await lessonRow(a)).toMatchObject({ empty, images });
    // And back.
    await write({ body: words("x"), revision: 1 });
    expect(await lessonRow(a)).toMatchObject({ empty: false, images: [] });
  });

  test.each<[string, object]>([
    ["no title", { title: "  " }],
    ["a long title", { title: "t".repeat(121) }],
    ["a title that is no text", { title: 5 }],
    ["no text", { body: undefined }],
    ["a text that is no document", { body: "<p>x</p>" }],
    ["an unknown block", { body: doc({ type: "iframe" }) }],
    ["a picture with a bad id", { body: doc(image("../x")) }],
    ["revision -1", { revision: -1 }],
    ["revision x", { revision: "x" }],
    ["a short save id", { save: "short" }],
    ["by someone", { by: "someone" }],
  ])("%s is refused, and nothing changes", async (_, wrong) => {
    const { write } = await first();
    const before = await everything();
    expect(await write(wrong as never)).toEqual(invalid);
    expect(await everything()).toEqual(before);
  });

  test("a text over the limit says so, and nothing changes", async () => {
    const { write } = await first();
    const before = await everything();
    expect(await write({ body: words("x".repeat(limits.lessonBytes)), title: "Over" })).toEqual({ ok: false, why: "too-long" });
    expect(await everything()).toEqual(before);
  });

  test.each([0, -1, 1.5, NaN, "x", "1", null, 2_147_483_648])("a lesson id of %j is gone", async (id) => {
    const { write } = await first();
    const before = await everything();
    expect(await write({}, id as number)).toEqual(gone);
    expect(await everything()).toEqual(before);
  });

  test("a lesson of another course, mine or not, is gone", async () => {
    const { write } = await first();
    const second = await seed();
    const theirs = await seed(budi);
    const before = await everything();
    for (const lesson of [second.lessonIds[0]!, theirs.lessonIds[0]!, 999]) expect(await write({ title: "Over" }, lesson)).toEqual(gone);
    expect(await everything()).toEqual(before);
  });

  test.each([2, 4])("revision %i when the server has 3 is 'changed', and nothing is written", async (revision) => {
    const { write } = await first();
    await db.update(lessons).set({ revision: 3 });
    const before = await everything();
    expect(await write({ revision, title: "Over" })).toEqual({ ok: false, why: "changed" });
    expect(await everything()).toEqual(before);
  });

  test("the same save again says saved and changes nothing", async () => {
    const { write } = await first();
    expect(await write({ save: "the-same-save", title: "Once" })).toEqual({ ok: true, revision: 1 });
    const before = await everything();
    expect(await write({ save: "the-same-save", title: "Once" })).toEqual({ ok: true, revision: 1 });
    expect(await write({ save: "the-same-save", title: "Twice", body: null })).toEqual({ ok: true, revision: 1 });
    expect(await everything()).toEqual(before);
  });

  test("a save id of one lesson doesn't count for another", async () => {
    const { course, write } = await first();
    await write({ save: "the-same-save" });
    expect(await write({ save: "the-same-save", title: "c2" }, course.lessonIds[2]!)).toEqual({ ok: true, revision: 1 });
    expect((await lessonRow(course.lessonIds[2]!))!.title).toBe("c2");
  });

  test("a published course's lesson is only saved by hand", async () => {
    const { write } = await first({ status: "published" });
    const before = await everything();
    expect(await write({ by: "itself" })).toEqual({ ok: false, why: "published" });
    expect(await everything()).toEqual(before);
    expect(await write({ by: "hand" })).toMatchObject({ ok: true });
  });

  test.each(["draft", "unpublished"] as const)("a lesson of a %s course saves by itself", async (status) => {
    const { write } = await first({ status });
    expect(await write({ by: "itself" })).toMatchObject({ ok: true });
  });

  test("the last lesson with something in it can't be emptied in a published course, and all is as before", async () => {
    const { course, write } = await first({ status: "published" });
    // One of the two written lessons can go.
    expect(await write({ body: blank, title: "a" })).toMatchObject({ ok: true });
    const before = await everything();
    expect(await write({ body: blank, title: "Renamed too" }, course.lessonIds[2]!)).toEqual({ ok: false, why: "nothing-to-read" });
    expect(await everything()).toEqual(before);
  });

  // The row lock can't be shown on PGlite, see below.
  test("of the last two written lessons emptied at the same moment, one is refused", async () => {
    const { course, write } = await first({ status: "published" });
    const answers = await Promise.all([write({ body: blank }), write({ body: blank, title: "c" }, course.lessonIds[2]!)]);
    expect(answers.map((answer) => answer.ok).sort()).toEqual([false, true]);
    expect((await publishedCourse(course.id))!.lessonCount).toBe(1);
  });

  test("a draft's last lesson can be emptied", async () => {
    const { course, write } = await first();
    await write({ body: blank });
    expect(await write({ body: blank, title: "c" }, course.lessonIds[2]!)).toMatchObject({ ok: true });
  });

  // See the note at the same test for the course page.
  test("of two saves started at the same moment with the same revision, one wins", async () => {
    const { a, write } = await first();
    const answers = await Promise.all([write({ title: "One" }), write({ title: "Two" })]);
    expect(answers.map((answer) => answer.ok).sort()).toEqual([false, true]);
    expect(answers.find((answer) => !answer.ok)).toEqual({ ok: false, why: "changed" });
    expect((await lessonRow(a))!.revision).toBe(1);
  });
});

/**
 * The answer to a save got lost, something else changed, and the page tries the same save again. Whatever it is told,
 * its next save must not overwrite what changed in between (spec §4: "Nothing is overwritten").
 */
describe("a save that is tried again after something else changed", () => {
  test("a lesson page doesn't get to overwrite a title the course page changed since", async () => {
    const course = await seed();
    const a = course.lessonIds[0]!;
    const input = page({ title: "a" });
    await saveLesson(ana, course.id, a, input);
    const outline = await outlineNow(course.id);
    outline[0]!.lessons[0]!.title = "Renamed on the course page";
    await save(course.id, { outline });

    const again = await saveLesson(ana, course.id, a, input);
    if (again.ok) await saveLesson(ana, course.id, a, page({ title: "a", revision: again.revision }));
    expect((await lessonRow(a))!.title).toBe("Renamed on the course page");
  });

  test("a course page doesn't get to overwrite a title a lesson page changed since", async () => {
    const course = await seed();
    const a = course.lessonIds[0]!;
    const input = await coursePage(course.id);
    await saveCourse(ana, course.id, input);
    await saveLesson(ana, course.id, a, page({ title: "Renamed on the lesson page" }));

    const again = await saveCourse(ana, course.id, input);
    // The page keeps what its author sees, and takes over only numbers and the revision.
    if (again.ok) await saveCourse(ana, course.id, { ...input, save: saveId(), revision: again.revision });
    expect((await lessonRow(a))!.title).toBe("Renamed on the lesson page");
  });
});

/** The server's side of the hardest cases in spec §7. */
describe("the hardest cases", () => {
  test("1: the answer is lost, the author types on, the retry goes out, and the new words arrive", async () => {
    const course = await seed();
    const a = course.lessonIds[0]!;
    const lost = page({ body: words("first words") });
    await saveLesson(ana, course.id, a, lost);
    const retry = await saveLesson(ana, course.id, a, lost);
    expect(retry).toEqual({ ok: true, revision: 1 });
    expect(await saveLesson(ana, course.id, a, page({ body: words("first words and more"), revision: 1 }))).toEqual({ ok: true, revision: 2 });
    expect((await lessonRow(a))!.body).toEqual(words("first words and more"));

    const outline = await coursePage(course.id, { details: { ...details, title: "First title" } });
    await saveCourse(ana, course.id, outline);
    const again = await saveCourse(ana, course.id, outline);
    expect(again.ok).toBe(true);
    expect(await save(course.id, { details: { ...details, title: "Last title" }, revision: again.ok ? again.revision : -1 })).toMatchObject({ ok: true });
    expect((await courseRow(course.id)).title).toBe("Last title");
  });

  test("2: a page's own saves, one after the other, never find it changed", async () => {
    const course = await seed();
    const a = course.lessonIds[0]!;
    let revision = 0;
    for (const title of ["a", "a2", "a2", "a3"]) {
      const answer = await saveLesson(ana, course.id, a, page({ title, revision, by: "itself" }));
      expect(answer).toMatchObject({ ok: true });
      revision = answer.ok ? answer.revision : -1;
    }
    let sent = await coursePage(course.id, { by: "itself" });
    for (const name of ["x", "y", "y"]) {
      sent.outline[0]!.lessons[0]!.title = name;
      const answer = await saveCourse(ana, course.id, sent);
      expect(answer).toMatchObject({ ok: true });
      if (answer.ok) sent = { ...sent, revision: answer.revision, save: saveId() };
    }
  });

  test("3: of two tabs on one lesson, the second finds it changed and the first one's text stays", async () => {
    const course = await seed();
    const a = course.lessonIds[0]!;
    expect(await saveLesson(ana, course.id, a, page({ body: words("first tab") }))).toMatchObject({ ok: true });
    expect(await saveLesson(ana, course.id, a, page({ body: words("second tab") }))).toEqual({ ok: false, why: "changed" });
    expect((await lessonRow(a))!.body).toEqual(words("first tab"));
  });

  test("4: a rename in the outline reaches an open lesson page, and the other way round", async () => {
    const course = await seed();
    const [a, , c] = course.lessonIds;
    const open = await coursePage(course.id);
    open.outline[0]!.lessons[0]!.title = "New in the outline";
    await saveCourse(ana, course.id, open);
    expect(await saveLesson(ana, course.id, a!, page({ title: "a", body: words("typed") }))).toEqual({ ok: false, why: "changed" });
    expect((await lessonRow(a!))!.title).toBe("New in the outline");

    const outline = await coursePage(course.id);
    await saveLesson(ana, course.id, c!, page({ title: "New on the lesson page" }));
    expect(await saveCourse(ana, course.id, outline)).toEqual({ ok: false, why: "changed" });
    expect((await lessonRow(c!))!.title).toBe("New on the lesson page");
  });

  test("5: saving a lesson that was deleted in the outline says it's gone", async () => {
    const course = await seed();
    const a = course.lessonIds[0]!;
    const outline = await outlineNow(course.id);
    outline[0]!.lessons.shift();
    await save(course.id, { outline });
    const before = await everything();
    expect(await saveLesson(ana, course.id, a, page())).toEqual(gone);
    expect(await everything()).toEqual(before);
  });

  test("6: a draft that was published meanwhile gets nothing to readers until it's saved by hand", async () => {
    const course = await seed();
    const a = course.lessonIds[0]!;
    await publish(ana, course.id);
    const late = page({ body: words("not for readers yet"), by: "itself" });
    expect(await saveLesson(ana, course.id, a, late)).toEqual({ ok: false, why: "published" });
    expect((await publishedLesson(course.id, a))!.lesson.body).toEqual(words("body of a"));
    expect(await saveLesson(ana, course.id, a, { ...late, by: "hand" })).toMatchObject({ ok: true });
    expect((await publishedLesson(course.id, a))!.lesson.body).toEqual(words("not for readers yet"));
  });
});

describe("a course that has no topic yet", () => {
  /** Every place that lists or opens courses for somebody who is not the author. */
  const elsewhere = async (id: number) => ({
    catalog: (await listPublished()).courses.map((course) => course.id),
    front: JSON.stringify(await catalogFront()).includes("Only a title"),
    counted: await countPublished(),
    found: (await listPublished({ search: "title" })).total,
    page: await publishedCourse(id),
    more: await moreCourses(id),
    admin: (await Promise.all([adminCourses(sari, "published"), adminCourses(sari, "taken-off")])).map(({ courses, found, total }) => [courses.length, found, total]),
  });
  const nowhere = { catalog: [], front: false, counted: [], found: 0, page: undefined, more: undefined, admin: [[0, 0, 0], [0, 0, 0]] };

  async function started() {
    const made = await createCourse(ana, { title: "Only a title" });
    if (!made.ok) throw new Error(made.why);
    return made.course.id;
  }

  test("is its author's to see, and nobody else's", async () => {
    const id = await started();
    expect((await myCourses(ana)).map((course) => course.id)).toEqual([id]);
    expect((await myCourse(ana, id))!.details.topicId).toBeNull();
    expect(await elsewhere(id)).toEqual(nowhere);
  });

  test("can't be published, not even past the app", async () => {
    const id = await started();
    expect(await save(id, { details: { title: "Only a title", description: "Words", level: "Beginner", topicId: null, cover: "indigo" }, outline: [{ title: "One", lessons: [{ title: "a" }] }] })).toMatchObject({ ok: true });
    const lesson = (await myCourse(ana, id))!.outline[0]!.lessons[0]!.id;
    expect(await saveLesson(ana, id, lesson, page())).toMatchObject({ ok: true });
    expect(await publish(ana, id)).toEqual({ ok: false, why: "nothing-to-read" });
    await expect(db.update(courses).set({ status: "published", publishedAt: new Date() }).where(eq(courses.id, id))).rejects.toMatchObject({ cause: { constraint: "courses_published_has_topic" } });
    expect(await elsewhere(id)).toEqual(nowhere);
  });

  test("a course that was published keeps a topic, also after an admin takes it off", async () => {
    const course = await seed(ana, { status: "published" });
    expect(await save(course.id, { details: { ...details, topicId: null } })).toEqual(invalid);
    expect(await takeOff(sari, course.id)).toBe(true);
    expect(await save(course.id, { details: { ...details, topicId: null } })).toEqual(invalid);
    expect((await adminCourses(sari, "taken-off")).courses).toMatchObject([{ id: course.id, topic: { id: backend } }]);
  });
});

describe("publish and unpublish", () => {
  test("a finished draft is published now", async () => {
    const course = await seed();
    const before = Date.now();
    expect(await publish(ana, course.id)).toEqual({ ok: true });
    const row = await courseRow(course.id);
    expect(row.status).toBe("published");
    expect(row.publishedAt!.getTime()).toBeGreaterThanOrEqual(before - 5_000);
    expect(await publishedCourse(course.id)).toBeDefined();
  });

  test("the date stays that of the first time", async () => {
    const course = await seed(ana, { status: "published" });
    for (const step of [publish, unpublish, publish, publish]) {
      expect(await step(ana, course.id)).toEqual({ ok: true });
      expect((await courseRow(course.id)).publishedAt).toEqual(new Date("2020-05-05"));
    }
    expect((await courseRow(course.id)).status).toBe("published");
  });

  test.each([
    ["draft", "draft"],
    ["published", "unpublished"],
    ["unpublished", "unpublished"],
  ] as const)("unpublishing a %s course leaves it %s", async (from, to) => {
    const course = await seed(ana, { status: from });
    expect(await unpublish(ana, course.id)).toEqual({ ok: true });
    expect((await courseRow(course.id)).status).toBe(to);
  });

  test.each<[string, (course: Seeded) => Promise<unknown>]>([
    ["without a description", (course) => db.update(courses).set({ description: "" }).where(eq(courses.id, course.id)).execute()],
    ["without chapters", (course) => db.delete(chapters).where(eq(chapters.courseId, course.id)).execute()],
    ["without lessons", () => db.delete(lessons).execute()],
    ["with only empty lessons", () => db.update(lessons).set({ empty: true }).execute()],
  ])("a course %s isn't published, and nothing changes", async (_, spoil) => {
    const course = await seed();
    await spoil(course);
    // Another course with something to read doesn't help.
    await seed();
    const before = await everything();
    expect(await publish(ana, course.id)).toEqual({ ok: false, why: "nothing-to-read" });
    expect(await everything()).toEqual(before);
  });

  test.each([ana, sari])("a course an admin took off can't be published by its author $name", async (author) => {
    const course = await seed(author, { status: "unpublished", takenOffAt: new Date("2026-01-01") });
    const before = await everything();
    expect(await publish(author, course.id)).toEqual({ ok: false, why: "taken-off" });
    await unpublish(author, course.id);
    expect(await everything()).toEqual(before);
  });
});

describe("deleteCourse", () => {
  test.each([{}, { status: "published" as const }, { status: "unpublished" as const, takenOffAt: new Date() }])("deletes the course with its chapters and lessons, and nothing else: %o", async (state) => {
    const other = await seed(ana, { title: "Stays" });
    const before = await everything();
    const course = await seed(ana, state);
    expect(await deleteCourse(ana, course.id)).toEqual({ ok: true });
    expect(await everything()).toEqual(before);
    expect(await myCourse(ana, other.id)).toBeDefined();
    expect(await deleteCourse(ana, course.id)).toEqual(gone);
  });
});

test("an error that is no refusal is not swallowed, and nothing is left half done", async () => {
  const course = await seed();
  const input = await coursePage(course.id, { outline: [{ title: "Fresh", lessons: [] }], save: "nul\0inside-save-id" });
  const before = await everything();
  const answer = await saveCourse(ana, course.id, input).catch((error: unknown) => error);
  expect(answer instanceof Error || (answer as { ok: boolean }).ok === false).toBe(true);
  expect(await everything()).toEqual(before);
});

// With a real Postgres and without these locks, two saves at the same moment both won in 25 of 25 tries, and 12 courses
// were made with room for 5.
describe("locks", () => {
  test("every change takes its course for itself before anything else", async () => {
    const course = await seed();
    const input = await coursePage(course.id);
    const changes = {
      saveCourse: () => saveCourse(ana, course.id, input),
      saveLesson: () => saveLesson(ana, course.id, course.lessonIds[0]!, page()),
      publish: () => publish(ana, course.id),
      unpublish: () => unpublish(ana, course.id),
      deleteCourse: () => deleteCourse(ana, course.id),
    };
    for (const [name, change] of Object.entries(changes)) expect((await askedInside(db, change))[0], name).toMatch(/from "courses" where .* for update$/);
  });

  test("the member's row is taken before their courses are counted", async () => {
    const asked = await askedInside(db, () => createCourse(ana, details));
    const lock = asked.findIndex((text) => /from "members" where .* for update$/.test(text));
    expect(lock).toBeGreaterThanOrEqual(0);
    expect(asked.findIndex((text) => /count\(/.test(text))).toBeGreaterThan(lock);
  });
});

test("a picture taken out of a lesson counts as used until now, the others don't change", async () => {
  const course = await seed();
  const lesson = course.lessonIds[0]!;
  const [stays, goes, elsewhere] = ["a", "b", "c"].map((letter) => letter.repeat(32)) as [string, string, string];
  const long = new Date("2026-01-01");
  await db.insert(images).values([stays, goes, elsewhere].map((id) => ({ id, memberId: ana.id, width: 1, height: 1, bytes: 1, createdAt: long, lastUsedAt: long })));
  await saveLesson(ana, course.id, lesson, page({ body: doc(image(stays), image(goes)) }));
  await saveLesson(ana, course.id, lesson, page({ body: doc(image(stays)), revision: 1 }));
  const used = new Map((await db.select().from(images)).map((row) => [row.id, row.lastUsedAt.getTime()]));
  expect([used.get(stays), used.get(elsewhere)]).toEqual([long.getTime(), long.getTime()]);
  expect(Date.now() - used.get(goes)!).toBeLessThan(60_000);
});

test.each(["its lesson", "its chapter", "its course"])("a picture whose %s is deleted counts as used until now", async (gone) => {
  const course = await seed();
  const picture = "a".repeat(32);
  const long = new Date("2026-01-01");
  await db.insert(images).values({ id: picture, memberId: ana.id, width: 1, height: 1, bytes: 1, createdAt: long, lastUsedAt: long });
  await saveLesson(ana, course.id, course.lessonIds[0]!, page({ body: doc(image(picture)) }));
  const input = await coursePage(course.id);
  const outline = gone === "its chapter" ? [] : input.outline.map((chapter) => ({ ...chapter, lessons: chapter.lessons.filter((lesson) => lesson.id !== course.lessonIds[0]) }));
  const answer = gone === "its course" ? await deleteCourse(ana, course.id) : await saveCourse(ana, course.id, { ...input, outline });
  expect(answer.ok).toBe(true);
  expect(Date.now() - (await db.select().from(images))[0]!.lastUsedAt.getTime()).toBeLessThan(60_000);
});
