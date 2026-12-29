import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { publishedCourse } from "./courses";
import * as admin from "./admin";
import { addTopic, adminCourses, adminMembers, adminOrders, allTopics, allowAgain, answerApplication, giveRole, hideTopic, howManyWait, perAdminPage, renameTopic, takeOff, waitingApplications } from "./admin";
import { apply, myApplication } from "./applications";
import { askedInside, useTestDatabase } from "./db/for-tests";
import { chapters, courses, lessons, members, mentorApplications, topics } from "./db/schema";
import type { AdminList, AdminOrder } from "./admin";
import type { Member } from "./permissions";
import { limits } from "../limits";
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
    { id: budi.id, name: budi.name, email: "budi@example.com" },
  ]);
  await db.insert(mentorApplications).values({ ...written, memberId: budi.id });
});

const ana: Member = { id: "ana", name: "Ana", image: null, role: "mentor", isAdmin: false };
const sari: Member = { id: "sari", name: "Sari", image: null, role: "student", isAdmin: true };
/** A student whose application waits. It has the number 1. */
const budi: Member = { id: "budi", name: "Budi", image: null, role: "student", isAdmin: false };
const written = { headline: "Developer", bio: "I teach", expertise: "SQL", portfolioUrl: "" };
const [backend, design, retired] = [1, 2, 3];
const words = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Read me" }] }] };

const everything = async () => ({
  topics: await db.select().from(topics).orderBy(topics.id),
  courses: await db.select().from(courses).orderBy(courses.id),
  chapters: await db.select().from(chapters).orderBy(chapters.id),
  lessons: await db.select().from(lessons).orderBy(lessons.id),
  members: await db.select().from(members).orderBy(members.id),
  applications: await db.select().from(mentorApplications).orderBy(mentorApplications.id),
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
    takeOff: (who, published) => takeOff(who, published),
    allowAgain: (who, _, off) => allowAgain(who, off),
    allTopics: (who) => allTopics(who),
    addTopic: (who) => addTopic(who, "Testing"),
    renameTopic: (who) => renameTopic(who, backend!, "Servers"),
    hideTopic: (who) => hideTopic(who, backend!, true),
    howManyWait: (who) => howManyWait(who),
    waitingApplications: (who) => waitingApplications(who),
    answerApplication: async (who) => (await answerApplication(who, 1, { answer: "approved" })).ok,
    "answerApplication, no": async (who) => (await answerApplication(who, 1, { answer: "declined", note: "Not yet" })).ok,
    adminMembers: (who) => adminMembers(who),
    "adminMembers, searched": (who) => adminMembers(who, { search: "budi" }),
    giveRole: (who) => giveRole(who, budi.id, "mentor"),
    "giveRole, taken away": (who) => giveRole(who, ana.id, "student"),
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
      await expect(call(impostors[who] as Who, published.id, off.id)).rejects.toThrow("This member may not do this");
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

  test("only published ones, the newest first, with who wrote them", async () => {
    const old = await seed({ title: "Old", publishedAt: new Date("2025-01-01") });
    const first = await seed({ title: "Same day" });
    const second = await seed({ title: "Same day, made later" });
    await seed({ title: "Draft", status: "draft", publishedAt: null });
    await seed({ title: "Unpublished", status: "unpublished" });
    await seed(takenOff);
    expect(await adminCourses(sari, "published")).toEqual({
      courses: [second, first, old].map(({ id }, i) => ({ id, title: ["Same day, made later", "Same day", "Old"][i], author: "Ana", ...shownWith, publishedAt: i < 2 ? new Date("2026-01-01") : new Date("2025-01-01"), takenOffAt: null })),
      found: 3,
      total: 3,
      steps: 1,
    });
  });

  test("a search looks in the title and the author's name, for every word", async () => {
    await seed({ title: "Git for all", authorName: "Rina" });
    await seed({ title: "CSS 100%", authorName: "Budi Git" });
    await seed({ title: "Git draft", status: "draft", publishedAt: null });
    const titles = async (search: string) => (await found("published", { search })).sort();
    expect(await titles("git")).toEqual(["CSS 100%", "Git for all"]);
    expect(await titles("RINA git")).toEqual(["Git for all"]);
    expect(await titles("%")).toEqual(["CSS 100%"]);
    expect(await titles("nobody")).toEqual([]);
  });

  test("the list of the ones taken off has them, the last one first", async () => {
    await seed();
    await seed({ status: "unpublished" });
    const early = await seed({ title: "Early", ...takenOff, takenOffAt: new Date("2026-02-01"), updatedAt: new Date("2026-01-15") });
    const late = await seed({ title: "Late", ...takenOff, takenOffAt: new Date("2026-03-01"), updatedAt: new Date("2026-03-02") });
    expect(await adminCourses(sari, "taken-off")).toEqual({
      courses: [
        { id: late.id, title: "Late", author: "Ana", ...shownWith, publishedAt: new Date("2026-01-01"), takenOffAt: new Date("2026-03-01") },
        { id: early.id, title: "Early", author: "Ana", ...shownWith, publishedAt: new Date("2026-01-01"), takenOffAt: new Date("2026-02-01") },
      ],
      found: 2,
      total: 2,
      steps: 1,
    });
  });

  test("the list of the ones taken off shows 20 more with each step, and each course once", async () => {
    // All at the same moment, so only their numbers tell them apart.
    await db.insert(courses).values(Array.from({ length: 41 }, (_, i) => ({ title: `Off ${i + 1}`, level: "Beginner" as const, topicId: backend!, authorName: "Ana", ...takenOff })));
    await seed();
    expect(await found("taken-off", { steps: 3 })).toEqual(Array.from({ length: 41 }, (_, i) => `Off ${41 - i}`));
    expect(await adminCourses(sari, "taken-off", { steps: 9 })).toMatchObject({ found: 41, total: 41, steps: 3 });
    expect(await adminCourses(sari, "published")).toMatchObject({ found: 1, steps: 1 });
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
    expect(perAdminPage).toBe(20);
    expect(await adminCourses(sari, "published")).toEqual({ courses: [], found: 0, total: 0, steps: 1 });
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

const roleOf = async (id: string) => (await db.select({ role: members.role }).from(members).where(eq(members.id, id)))[0]?.role;
const application = async (number = 1) => (await db.select().from(mentorApplications).where(eq(mentorApplications.id, number)))[0]!;

describe("waitingApplications", () => {
  test("whoever asked first is on top, with everything they wrote, and answered ones are gone", async () => {
    await db.insert(members).values([1, 2, 3].map((n) => ({ id: `m${n}`, name: `Member ${n}`, email: `m${n}@example.com` })));
    const at = (day: number) => new Date(2020, 0, day);
    await db.insert(mentorApplications).values([
      { ...written, memberId: "m1", createdAt: at(3) },
      { ...written, memberId: "m2", createdAt: at(1), portfolioUrl: "https://example.org/" },
      { ...written, memberId: "m3", createdAt: at(2), status: "declined", reviewedAt: at(4) },
    ]);
    const { applications, found, steps } = await waitingApplications(sari);
    expect([found, steps, applications.map((one) => one.name)]).toEqual([2 + 1, 1, ["Member 2", "Member 1", "Budi"]]);
    expect(applications[0]).toEqual({ id: 3, name: "Member 2", ...written, portfolioUrl: "https://example.org/", sentAt: at(1) });
    expect(await howManyWait(sari)).toBe(3);
  });

  test("20 more with each step, and never more steps than there are", async () => {
    await db.insert(members).values(Array.from({ length: 41 }, (_, n) => ({ id: `m${n}`, name: `Member ${n}`, email: `m${n}@example.com` })));
    await db.insert(mentorApplications).values(Array.from({ length: 41 }, (_, n) => ({ ...written, memberId: `m${n}` })));
    const seen = async (steps: number) => (({ applications, found, steps }) => [applications.length, found, steps])(await waitingApplications(sari, steps));
    expect([await seen(1), await seen(2), await seen(3), await seen(99), await seen(NaN)]).toEqual([[20, 42, 1], [40, 42, 2], [42, 42, 3], [42, 42, 3], [20, 42, 1]]);
  });
});

describe("answerApplication", () => {
  test("a yes makes them a mentor at once, and says who answered, when and with which note", async () => {
    expect(await answerApplication(sari, 1, { answer: "approved", note: " Welcome\n here " })).toEqual({ ok: true });
    expect(await application()).toMatchObject({ ...written, status: "approved", reviewedBy: "sari", reviewNote: "Welcome here", reviewedAt: expect.any(Date) });
    expect(await roleOf("budi")).toBe("mentor");
    expect(await howManyWait(sari)).toBe(0);
  });

  test("a no changes no role, and they can ask again", async () => {
    expect(await answerApplication(sari, 1, { answer: "declined" })).toEqual({ ok: true });
    expect(await roleOf("budi")).toBe("student");
    expect(await myApplication(budi)).toMatchObject({ status: "declined", note: "" });
    expect(await apply(budi, written)).toEqual({ ok: true });
    expect(await howManyWait(sari)).toBe(1);
  });

  test("the first answer counts. The same one again by the same admin is fine", async () => {
    const no = { answer: "declined", note: "Not yet" };
    expect(await answerApplication(sari, 1, no)).toEqual({ ok: true });
    const before = await everything();
    expect(await answerApplication(sari, 1, no)).toEqual({ ok: true });
    expect(await answerApplication({ ...ana, isAdmin: true }, 1, no)).toEqual({ ok: false, why: "changed" });
    expect(await answerApplication(sari, 1, { ...no, note: "Other" })).toEqual({ ok: false, why: "changed" });
    expect(await answerApplication(sari, 1, { answer: "approved", note: "Not yet" })).toEqual({ ok: false, why: "changed" });
    expect(await everything()).toEqual(before);
  });

  test("two answers at the same moment: one of them counts, and the role is what that one says", async () => {
    const got = await Promise.all([answerApplication(sari, 1, { answer: "approved" }), answerApplication({ ...ana, isAdmin: true }, 1, { answer: "declined" })]);
    expect(got.filter((one) => one.ok)).toHaveLength(1);
    expect(await roleOf("budi")).toBe((await application()).status === "approved" ? "mentor" : "student");
  });

  test.each([undefined, null, "approved", {}, { answer: "pending" }, { answer: "yes" }, { answer: "approved", note: 5 }, { answer: "approved", note: "a".repeat(limits.adminNote + 1) }])("%j is refused", async (input) => {
    const before = await everything();
    expect(await answerApplication(sari, 1, input)).toEqual({ ok: false, why: "invalid" });
    expect(await everything()).toEqual(before);
  });

  test("the longest note fits, and an application that isn't there is gone", async () => {
    expect(await answerApplication(sari, 99, { answer: "approved" })).toEqual({ ok: false, why: "gone" });
    expect(await answerApplication(sari, 1, { answer: "declined", note: "a".repeat(limits.adminNote) })).toEqual({ ok: true });
  });
});

describe("adminMembers", () => {
  const names = async (search = "", steps = 1) => (await adminMembers(sari, { search, steps })).members.map((one) => one.name);

  test("without a search the mentors, and with one everyone whose name has every word", async () => {
    await db.update(members).set({ role: "mentor" }).where(eq(members.id, "ana"));
    await db.insert(members).values([
      { id: "b2", name: "budi santoso", email: "b2@example.com" },
      { id: "o", name: "O’Brien", email: "o@example.com", role: "mentor" },
    ]);
    expect(await names()).toEqual(["Ana", "O’Brien"]);
    expect(await names("BUDI")).toEqual(["Budi", "budi santoso"]);
    expect(await names("san bud")).toEqual(["budi santoso"]);
    expect(await names("o'brien")).toEqual(["O’Brien"]);
    // An address isn't searched: it is shown to nobody.
    for (const none of ["example.com", "nobody", "%", "_"]) expect(await names(none), none).toEqual([]);
  });

  test("says how many courses are published, and nothing about the others or the address", async () => {
    await seed();
    await seed({ status: "draft", publishedAt: null });
    await seed(takenOff);
    expect((await adminMembers(sari, { search: "ana" })).members).toEqual([{ id: "ana", name: "Ana", role: "student", joinedAt: expect.any(Date), published: 1 }]);
    expect((await adminMembers(sari, { search: "budi" })).members[0]!.published).toBe(0);
  });

  test("20 more with each step", async () => {
    await db.insert(members).values(Array.from({ length: 25 }, (_, n) => ({ id: `m${n}`, name: `Many ${String(n).padStart(2, "0")}`, email: `m${n}@example.com` })));
    expect([(await names("many")).length, (await names("many", 2)).length, (await names("many", 9)).length]).toEqual([20, 25, 25]);
    expect((await names("many"))[0]).toBe("Many 00");
    expect(await adminMembers(sari, { search: "many", steps: 9 })).toMatchObject({ found: 25, steps: 2 });
  });
});

describe("giveRole", () => {
  test("gives and takes the role, as often as asked, and for the admin themselves too", async () => {
    for (const [id, role] of [["ana", "mentor"], ["ana", "mentor"], ["ana", "student"], ["ana", "student"], ["sari", "mentor"]] as const) {
      expect(await giveRole(sari, id, role)).toBe(true);
      expect(await roleOf(id)).toBe(role);
    }
    expect(await giveRole(sari, "nobody", "mentor")).toBe(false);
  });

  test("an application that waits is answered with a yes. Taking the role away leaves it as it is", async () => {
    await giveRole(sari, "budi", "student");
    expect((await application()).status).toBe("pending");
    await giveRole(sari, "ana", "mentor");
    expect((await application()).status).toBe("pending");
    await giveRole(sari, "budi", "mentor");
    expect(await application()).toMatchObject({ status: "approved", reviewedBy: "sari", reviewNote: "" });
    await giveRole(sari, "budi", "student");
    expect((await application()).status).toBe("approved");
    expect(await apply(budi, written)).toEqual({ ok: true });
  });

  test("taking it away touches no course", async () => {
    await seed();
    await seed({ status: "draft", publishedAt: null });
    const before = await everything();
    await giveRole(sari, "ana", "student");
    expect({ ...(await everything()), members: [] }).toEqual({ ...before, members: [] });
  });
});
