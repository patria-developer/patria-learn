import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { publishedCourse } from "./courses";
import * as admin from "./admin";
import { addTopic, adminCourses, adminOrders, allTopics, allowAgain, coursesPerAdminPage, hideTopic, newestCourses, renameTopic, takeOff, takenOffCourses } from "./admin";
import { askedInside, useTestDatabase } from "./db/for-tests";
import { chapters, courses, lessons, members, topics } from "./db/schema";
import type { AdminList, AdminOrder } from "./admin";
import type { Member } from "./permissions";
import { publish, saveCourse, saveLesson } from "./writing";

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
  await db.insert(members).values([
    { id: ana.id, name: ana.name, email: "ana@example.com" },
    { id: sari.id, name: sari.name, email: "sari@example.com" },
  ]);
});

const ana: Member = { id: "ana", name: "Ana", image: null, isAdmin: false };
const sari: Member = { id: "sari", name: "Sari", image: null, isAdmin: true };
const [backend, design, retired] = [1, 2, 3];
const words = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Read me" }] }] };

const everything = async () => ({
  topics: await db.select().from(topics).orderBy(topics.id),
  courses: await db.select().from(courses).orderBy(courses.id),
  chapters: await db.select().from(chapters).orderBy(chapters.id),
  lessons: await db.select().from(lessons).orderBy(lessons.id),
});

/** Ana's course, published in January with one written lesson, unless told otherwise. */
async function seed(values: Partial<typeof courses.$inferInsert> = {}) {
  const [course] = await db
    .insert(courses)
    .values({ title: "Git", description: "Save your work", level: "Beginner", topicId: backend!, authorId: ana.id, authorName: ana.name, status: "published", publishedAt: new Date("2026-01-01"), ...values })
    .returning();
  const [chapter] = await db.insert(chapters).values({ courseId: course!.id, title: "One", position: 0 }).returning();
  const [lesson] = await db.insert(lessons).values({ chapterId: chapter!.id, title: "a", position: 0, body: words }).returning();
  return { id: course!.id, chapterId: chapter!.id, lessonId: lesson!.id };
}
const row = async (id: number) => (await db.select().from(courses).where(eq(courses.id, id)))[0]!;
const takenOff = { status: "unpublished" as const, takenOffAt: new Date("2026-02-01") };
/** What a row of an admin's list shows of a seeded course, besides its title, author and dates. */
const shownWith = { topic: { id: 1, name: "Backend" }, cover: "indigo", picture: null };

describe("only admins", () => {
  type Who = Member | undefined;
  const calls: Record<string, (who: Who, published: number, off: number) => Promise<unknown>> = {
    adminCourses: (who) => adminCourses(who, "published"),
    "adminCourses, taken off": (who) => adminCourses(who, "taken-off", { search: "git", order: "title", steps: 2 }),
    newestCourses: (who) => newestCourses(who),
    takenOffCourses: (who) => takenOffCourses(who),
    takeOff: (who, published) => takeOff(who, published),
    allowAgain: (who, _, off) => allowAgain(who, off),
    allTopics: (who) => allTopics(who),
    addTopic: (who) => addTopic(who, "Testing"),
    renameTopic: (who) => renameTopic(who, backend!, "Servers"),
    hideTopic: (who) => hideTopic(who, backend!, true),
  };

  test("every function of admin.ts is in the table", () => {
    const there = Object.entries(admin).filter(([, value]) => typeof value === "function").map(([name]) => name);
    expect([...new Set(Object.keys(calls).map((name) => name.split(",")[0]))].sort()).toEqual(there.sort());
  });

  const impostors: Record<string, unknown> = {
    "a member": ana,
    "nobody": undefined,
    "null": null,
    'isAdmin: "yes"': { ...ana, isAdmin: "yes" },
    "isAdmin: 1": { ...ana, isAdmin: 1 },
    "no isAdmin": { id: "ana", name: "Ana" },
  };
  for (const [name, call] of Object.entries(calls)) {
    test.each(Object.keys(impostors))(`${name} refuses %s and changes nothing`, async (who) => {
      const published = await seed();
      const off = await seed(takenOff);
      const before = await everything();
      await expect(call(impostors[who] as Who, published.id, off.id)).rejects.toThrow("Only admins may do this");
      expect(await everything()).toEqual(before);
    });

    test(`${name} works for an admin`, async () => {
      const published = await seed();
      const off = await seed(takenOff);
      const answer = await call(sari, published.id, off.id);
      expect(answer).not.toBe(false);
      expect(answer).not.toBe("gone");
    });
  }
});

describe("newestCourses", () => {
  const many = (amount: number) =>
    db.insert(courses).values(Array.from({ length: amount }, (_, i) => ({ title: `Course ${i + 1}`, level: "Beginner" as const, topicId: backend!, authorName: "Ana", status: "published" as const, publishedAt: new Date(2026, 0, i + 1) })));

  test("only published ones, the newest first, with who wrote them", async () => {
    const old = await seed({ title: "Old", publishedAt: new Date("2025-01-01") });
    const first = await seed({ title: "Same day" });
    const second = await seed({ title: "Same day, made later" });
    await seed({ title: "Draft", status: "draft", publishedAt: null });
    await seed({ title: "Unpublished", status: "unpublished" });
    await seed(takenOff);
    expect(await newestCourses(sari)).toEqual({
      courses: [second, first, old].map(({ id }, i) => ({ id, title: ["Same day, made later", "Same day", "Old"][i], author: "Ana", ...shownWith, publishedAt: i < 2 ? new Date("2026-01-01") : new Date("2025-01-01"), takenOffAt: null })),
      page: 1,
      pageCount: 1,
    });
  });

  test("20 to a page", async () => {
    expect(coursesPerAdminPage).toBe(20);
    expect(await newestCourses(sari)).toEqual({ courses: [], page: 1, pageCount: 1 });
    await many(41);
    const sizes = [];
    for (const page of [1, 2, 3]) sizes.push((await newestCourses(sari, page)).courses.length);
    expect(sizes).toEqual([20, 20, 1]);
    expect((await newestCourses(sari, 2)).courses[0]?.title).toBe("Course 21");
  });

  test("a search looks in the title and the author's name, for every word", async () => {
    await seed({ title: "Git for all", authorName: "Rina" });
    await seed({ title: "CSS 100%", authorName: "Budi Git" });
    await seed({ title: "Git draft", status: "draft", publishedAt: null });
    const found = async (words: string) => (await newestCourses(sari, 1, words)).courses.map((course) => course.title).sort();
    expect(await found("git")).toEqual(["CSS 100%", "Git for all"]);
    expect(await found("RINA git")).toEqual(["Git for all"]);
    expect(await found("%")).toEqual(["CSS 100%"]);
    expect(await found("nobody")).toEqual([]);
    await many(41);
    expect(await newestCourses(sari, 9, "course")).toMatchObject({ page: 3, pageCount: 3 });
    // The pages of what was found, not of everything.
    expect(await newestCourses(sari, 9, "rina")).toMatchObject({ page: 1, pageCount: 1 });
  });

  test.each([[4, 3], [1e9, 3], [0, 1], [-1, 1], [1.5, 1], [NaN, 1], [Infinity, 1]])("page %d is page %i", async (asked, shown) => {
    await many(41);
    expect(await newestCourses(sari, asked)).toMatchObject({ page: shown, pageCount: 3 });
  });
});

describe("adminCourses", () => {
  const found = async (list: AdminList, asked: Parameters<typeof adminCourses>[2] = {}) => (await adminCourses(sari, list, asked)).courses.map((course) => course.title);
  const day = (number: number) => new Date(2026, 0, number);
  const offOn = (number: number) => ({ ...takenOff, takenOffAt: day(number) });

  test.each<AdminList>(["published", "taken-off"])("the %s list never has a draft or a course its author unpublished, whatever is asked", async (list) => {
    await seed({ title: "Secret draft", status: "draft", publishedAt: null, authorName: "Okapi" });
    await seed({ title: "Secret unpublished", status: "unpublished", authorName: "Okapi" });
    for (const search of ["", "secret", "okapi", "e", "%", "' or 1=1 --"]) {
      for (const order of [...adminOrders, "made up" as AdminOrder]) {
        expect(await adminCourses(sari, list, { search, order, steps: 9 })).toEqual({ courses: [], found: 0, total: 0, steps: 1 });
      }
    }
  });

  test("the search looks in both lists, and each row has its topic and cover", async () => {
    await seed({ title: "Git live", topicId: design!, cover: "teal" });
    await seed({ title: "Git off", ...takenOff });
    await seed({ title: "CSS", authorName: "Rina" });
    await seed({ title: "Sass", authorName: "Rina", ...takenOff });
    expect(await found("published", { search: "git" })).toEqual(["Git live"]);
    expect(await found("taken-off", { search: "git" })).toEqual(["Git off"]);
    expect(await found("taken-off", { search: "RINA sass" })).toEqual(["Sass"]);
    expect(await adminCourses(sari, "published", { search: "git" })).toMatchObject({ found: 1, total: 2, courses: [{ topic: { id: design, name: "Design" }, cover: "teal" }] });
    expect(await adminCourses(sari, "taken-off", { search: "nobody" })).toEqual({ courses: [], found: 0, total: 2, steps: 1 });
  });

  test("newest goes by when it was published, or for one taken off by when that was", async () => {
    await seed({ title: "Published first", publishedAt: day(1) });
    await seed({ title: "Published last", publishedAt: day(2) });
    await seed({ title: "Taken off last", publishedAt: day(1), ...offOn(9) });
    await seed({ title: "Taken off first", publishedAt: day(2), ...offOn(8) });
    expect(await found("published")).toEqual(["Published last", "Published first"]);
    expect(await found("taken-off")).toEqual(["Taken off last", "Taken off first"]);
  });

  test.each<AdminList>(["published", "taken-off"])("the %s list goes by title or author, as a dictionary does", async (list) => {
    const state = list === "published" ? {} : takenOff;
    const add = (title: string, authorName: string, publishedAt: number) => seed({ title, authorName, publishedAt: day(publishedAt), ...state });
    await add("zebra", "Ani", 1);
    await add("Émile", "budi", 2);
    await add("apple", "Citra", 3);
    await add("Fig", "Ani", 4);
    expect(await found(list, { order: "title" })).toEqual(["apple", "Émile", "Fig", "zebra"]);
    expect(await found(list, { order: "author" })).toEqual(["Fig", "zebra", "Émile", "apple"]);
    expect(await found(list, { order: "made up" as AdminOrder })).toEqual(await found(list, { order: "newest" }));
  });

  test.each<AdminOrder>(["newest", "title", "author"])("courses that are the same by %s are the newest first, then by their number", async (order) => {
    const older = await seed({ publishedAt: day(1) });
    const one = await seed({ publishedAt: day(2) });
    const two = await seed({ publishedAt: day(2) });
    expect((await adminCourses(sari, "published", { order })).courses.map(({ id }) => id)).toEqual([two.id, one.id, older.id]);
  });

  test("20 more with each step, and never more steps than there are", async () => {
    await db.insert(courses).values(Array.from({ length: 41 }, (_, i) => ({ title: `Course ${i + 1}`, level: "Beginner" as const, topicId: backend!, authorName: "Ana", status: "published" as const, publishedAt: day(i + 1) })));
    const at = async (steps: number) => {
      const answer = await adminCourses(sari, "published", { steps });
      return [answer.courses.length, answer.steps, answer.found];
    };
    expect(await at(1)).toEqual([20, 1, 41]);
    expect(await at(2)).toEqual([40, 2, 41]);
    for (const steps of [3, 4, 1e300]) expect(await at(steps)).toEqual([41, 3, 41]);
    for (const steps of [0, -1, 1.5, NaN, Infinity]) expect(await at(steps)).toEqual([20, 1, 41]);
    // What a step shows starts with what the step before showed.
    expect((await found("published", { steps: 2 })).slice(0, 20)).toEqual(await found("published"));
  });
});

describe("taking off and allowing again", () => {
  test("taking off unpublishes and notes when, and keeps the date of publishing", async () => {
    const course = await seed({ updatedAt: new Date("2026-01-02") });
    const other = await seed();
    const otherRow = await row(other.id);
    const before = Date.now();
    expect(await takeOff(sari, course.id)).toBe(true);
    const after = await row(course.id);
    expect(after).toMatchObject({ status: "unpublished", publishedAt: new Date("2026-01-01"), updatedAt: new Date("2026-01-02") });
    expect(after.takenOffAt!.getTime()).toBeGreaterThanOrEqual(before - 5_000);
    expect(await publishedCourse(course.id)).toBeUndefined();
    expect(await row(other.id)).toEqual(otherRow);
  });

  test.each<[string, Partial<typeof courses.$inferInsert>]>([
    ["a draft", { status: "draft", publishedAt: null }],
    ["an unpublished course", { status: "unpublished" }],
    ["a course that is already off", takenOff],
  ])("taking off %s says no and changes nothing", async (_, state) => {
    const course = await seed(state);
    await seed();
    const before = await everything();
    expect(await takeOff(sari, course.id)).toBe(false);
    expect(await takeOff(sari, 999)).toBe(false);
    expect(await everything()).toEqual(before);
  });

  test("the database refuses a course that is both published and taken off", async () => {
    await expect(seed({ status: "published", takenOffAt: new Date() })).rejects.toThrow();
  });

  test("the list has the ones taken off, the last one first", async () => {
    await seed();
    await seed({ status: "unpublished" });
    const early = await seed({ title: "Early", ...takenOff, takenOffAt: new Date("2026-02-01"), updatedAt: new Date("2026-01-15") });
    const late = await seed({ title: "Late", ...takenOff, takenOffAt: new Date("2026-03-01"), updatedAt: new Date("2026-03-02") });
    expect(await takenOffCourses(sari)).toEqual({
      courses: [
        { id: late.id, title: "Late", author: "Ana", ...shownWith, publishedAt: new Date("2026-01-01"), takenOffAt: new Date("2026-03-01") },
        { id: early.id, title: "Early", author: "Ana", ...shownWith, publishedAt: new Date("2026-01-01"), takenOffAt: new Date("2026-02-01") },
      ],
      page: 1,
      pageCount: 1,
    });
  });

  test("the list has pages of its own, and each course is on one of them", async () => {
    // All at the same moment, so only their numbers tell them apart.
    await db.insert(courses).values(Array.from({ length: 41 }, (_, i) => ({ title: `Off ${i + 1}`, level: "Beginner" as const, topicId: backend!, authorName: "Ana", ...takenOff })));
    await seed();
    const titles = [];
    for (const page of [1, 2, 3]) titles.push(...(await takenOffCourses(sari, page)).courses.map(({ title }) => title));
    expect(titles).toEqual(Array.from({ length: 41 }, (_, i) => `Off ${41 - i}`));
    expect(await takenOffCourses(sari, 9)).toMatchObject({ page: 3, pageCount: 3 });
    expect(await newestCourses(sari)).toMatchObject({ page: 1, pageCount: 1 });
  });

  // Spec §7, case 17, and a review: what its author changed since then was saved by itself, and nobody has read it.
  test("allowing it again publishes nothing: the author does, with what is there by then", async () => {
    const course = await seed();
    const other = await seed(takenOff);
    await takeOff(sari, course.id);
    const halfWay = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "half a sent" }] }] };
    expect((await saveLesson(ana, course.id, course.lessonId, { revision: 0, save: "a-new-save-id", by: "itself", title: "a", body: halfWay })).ok).toBe(true);
    expect(await publish(ana, course.id)).toEqual({ ok: false, why: "taken-off" });
    const otherRow = await row(other.id);

    expect(await allowAgain(sari, course.id)).toBe(true);
    expect(await row(course.id)).toMatchObject({ status: "unpublished", takenOffAt: null, publishedAt: new Date("2026-01-01") });
    expect(await publishedCourse(course.id)).toBeUndefined();
    expect(await row(other.id)).toEqual(otherRow);
    expect(await allowAgain(sari, course.id)).toBe(false);

    expect(await publish(ana, course.id)).toEqual({ ok: true });
    expect(await publishedCourse(course.id)).toBeDefined();
    expect((await row(course.id)).publishedAt).toEqual(new Date("2026-01-01"));
  });

  test.each<[string, Partial<typeof courses.$inferInsert>]>([
    ["a draft", { status: "draft", publishedAt: null }],
    ["a published course", {}],
    ["one its author unpublished", { status: "unpublished" }],
  ])("allowing %s again says no and changes nothing", async (_, state) => {
    const course = await seed(state);
    const before = await everything();
    expect(await allowAgain(sari, course.id)).toBe(false);
    expect(await allowAgain(sari, 999)).toBe(false);
    expect(await everything()).toEqual(before);
  });
});

describe("topics", () => {
  test("hiding takes every topic for itself first, or two admins could hide the last two", async () => {
    await expect(askedInside(db, () => hideTopic(sari, backend!, true))).resolves.toEqual([expect.stringMatching(/from "topics" for update$/), expect.stringMatching(/^update "topics"/)]);
  });

  const names = async () => (await allTopics(sari)).map((topic) => topic.name);

  test("the list has the hidden ones too, in order, and counts published courses", async () => {
    await db.insert(topics).values([{ name: "Zoo", position: 5 }, { name: "Ants", position: 20 }]);
    await seed();
    await seed();
    await seed({ status: "draft", publishedAt: null });
    await seed(takenOff);
    await seed({ topicId: retired! });
    expect((await allTopics(sari)).map(({ name, hidden, courses: total }) => [name, hidden, total])).toEqual([
      ["Zoo", false, 0],
      ["Backend", false, 2],
      ["Ants", false, 0],
      ["Design", false, 0],
      ["Retired", true, 1],
    ]);
  });

  test("a new topic goes to the end, with its name cleaned", async () => {
    expect(await addTopic(sari, "  Data \n science\0 ")).toBe("done");
    expect(await names()).toEqual(["Backend", "Design", "Retired", "Data science"]);
    expect((await db.select().from(topics).where(eq(topics.name, "Data science")))[0]).toMatchObject({ position: 40, hidden: false });
  });

  test("the first topic of all can be added", async () => {
    await db.delete(topics);
    expect(await addTopic(sari, "First")).toBe("done");
    expect(await names()).toEqual(["First"]);
  });

  test.each<[unknown, string]>([
    ["", "no-name"], ["   ", "no-name"], ["\0", "no-name"], [undefined, "no-name"], [null, "no-name"], [5, "no-name"], [["x"], "no-name"],
    ["t".repeat(41), "too-long"],
    ["Backend", "taken"], ["BACKEND", "taken"], ["  design ", "taken"], ["retired", "taken"],
  ])("the name %j is %s, for a new topic and a rename, and nothing changes", async (name, answer) => {
    // Renaming "Design" to " design " is its own name, so another topic is renamed.
    const renamed = String(name).trim().toLowerCase() === "design" ? backend! : design!;
    const before = await everything();
    expect(await addTopic(sari, name)).toBe(answer);
    expect(await renameTopic(sari, renamed, name)).toBe(answer);
    expect(await everything()).toEqual(before);
  });

  test("40 letters fit", async () => {
    expect(await addTopic(sari, "t".repeat(40))).toBe("done");
    expect(await renameTopic(sari, design!, "u".repeat(40))).toBe("done");
  });

  test.each(["BACKEND", "Backend", "Servers"])("Backend can be renamed to %s", async (name) => {
    expect(await renameTopic(sari, backend!, name)).toBe("done");
    expect(await names()).toEqual([name, "Design", "Retired"]);
  });

  test("renaming a topic that isn't there is 'gone'", async () => {
    const before = await everything();
    expect(await renameTopic(sari, 999, "New")).toBe("gone");
    expect(await everything()).toEqual(before);
  });

  test("a hidden topic keeps its courses and can be shown again", async () => {
    await seed();
    expect(await hideTopic(sari, backend!, true)).toBe("done");
    expect((await allTopics(sari))[0]).toMatchObject({ hidden: true, courses: 1 });
    expect(await hideTopic(sari, backend!, false)).toBe("done");
    expect((await allTopics(sari))[0]).toMatchObject({ hidden: false });
  });

  test("the last shown topic can't be hidden", async () => {
    expect(await hideTopic(sari, design!, true)).toBe("done");
    const before = await everything();
    expect(await hideTopic(sari, backend!, true)).toBe("last-one");
    expect(await everything()).toEqual(before);
    // Hiding one that is hidden already, and showing the only shown one, take nothing away.
    expect(await hideTopic(sari, design!, true)).toBe("done");
    expect(await hideTopic(sari, backend!, false)).toBe("done");
    expect(await everything()).toEqual(before);
  });

  test("two admins can't hide the last two at the same moment", async () => {
    const answers = await Promise.all([hideTopic(sari, backend!, true), hideTopic(sari, design!, true)]);
    expect(answers.sort()).toEqual(["done", "last-one"]);
  });

  test.each([true, false])("a topic that isn't there is 'gone' (hidden: %s)", async (hidden) => {
    const before = await everything();
    expect(await hideTopic(sari, 999, hidden)).toBe("gone");
    expect(await everything()).toEqual(before);
  });
});
