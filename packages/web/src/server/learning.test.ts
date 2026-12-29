import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { DELETE, PUT } from "../app/api/my-learning/courses/[course]/route";
import { DELETE as unmark, PUT as mark } from "../app/api/my-learning/lessons/[lesson]/finished/route";
import { PUT as write } from "../app/api/my-learning/lessons/[lesson]/note/route";
import { savedBy, savedPerStep } from "./courses";
import { useTestDatabase } from "./db/for-tests";
import { chapters, courses, finishedLessons, lessonNotes, lessons, members, savedCourses, topics } from "./db/schema";
import { finishedIn, finishLesson, isSaved, noteOf, saveCourse, saveNote, unfinishLesson, unsaveCourse } from "./learning";
import { currentMember } from "./member";
import type { Member } from "./permissions";

vi.mock("./settings", () => ({ settings: () => ({ SITE_ADDRESS: "http://site.test" }) }));
vi.mock("./member", () => ({ currentMember: vi.fn() }));

const member = (id: string): Member => ({ id, name: id, image: null, role: "student", isAdmin: false });
const [ana, budi] = [member("ana"), member("budi")];
const usual = { topicId: 1, level: "Beginner" as const, authorName: "Dimas" };
const day = (number: number) => new Date(2026, 0, number);

let db: Awaited<ReturnType<typeof useTestDatabase>>;
beforeAll(async () => {
  db = await useTestDatabase();
}, 30_000);
beforeEach(async () => {
  vi.mocked(currentMember).mockResolvedValue(ana);
  await db.execute(sql`truncate members, topics, courses, chapters, lessons, saved_courses, finished_lessons, lesson_notes restart identity cascade`);
  await db.insert(topics).values({ name: "Backend", position: 1 });
  await db.insert(members).values([ana, budi].map(({ id, name }) => ({ id, name, email: `${id}@example.com` })));
  await db.insert(courses).values([
    { title: "Git", ...usual, status: "published", publishedAt: day(1) },
    { title: "Draft", ...usual, authorId: "ana" },
    { title: "Unpublished", ...usual, status: "unpublished", publishedAt: day(1) },
    { title: "Taken off", ...usual, status: "unpublished", publishedAt: day(1), takenOffAt: day(2) },
    { title: "SQL", ...usual, status: "published", publishedAt: day(3) },
  ]);
});
const [git, draft, unpublished, takenOff, sqlCourse] = [1, 2, 3, 4, 5];
const all = () => db.select({ member: savedCourses.memberId, course: savedCourses.courseId }).from(savedCourses).orderBy(savedCourses.memberId, savedCourses.courseId);
const titles = async (id = "ana") => (await savedBy(id)).courses.map((course) => course.title);

describe("saveCourse and unsaveCourse", () => {
  test("a published course is saved for whoever asks, and for nobody else", async () => {
    expect(await saveCourse(ana, git)).toEqual({ ok: true });
    expect([await isSaved(ana, git), await isSaved(budi, git), await isSaved(ana, sqlCourse)]).toEqual([true, false, false]);
    expect(await all()).toEqual([{ member: "ana", course: git }]);
  });

  test("twice is once, and keeps the first day", async () => {
    await db.insert(savedCourses).values({ memberId: "ana", courseId: git, createdAt: day(5) });
    expect(await Promise.all([saveCourse(ana, git), saveCourse(ana, git)])).toEqual([{ ok: true }, { ok: true }]);
    expect(await db.select().from(savedCourses)).toEqual([{ memberId: "ana", courseId: git, createdAt: day(5) }]);
  });

  test("a course that can't be read is gone, the member's own draft too, and nothing is stored", async () => {
    for (const course of [draft, unpublished, takenOff, 99]) expect(await saveCourse(ana, course), String(course)).toEqual({ ok: false, why: "gone" });
    expect(await all()).toEqual([]);
  });

  test("removing takes only one's own, also of a course that was unpublished since, and is fine twice", async () => {
    await db.insert(savedCourses).values([git, unpublished].flatMap((courseId) => ["ana", "budi"].map((memberId) => ({ memberId, courseId }))));
    for (const course of [git, unpublished, git, 99]) expect(await unsaveCourse(ana, course)).toEqual({ ok: true });
    expect(await all()).toEqual([{ member: "budi", course: git }, { member: "budi", course: unpublished }]);
  });

  test("it goes with the course and with the member", async () => {
    await db.insert(savedCourses).values([{ memberId: "ana", courseId: git }, { memberId: "ana", courseId: sqlCourse }, { memberId: "budi", courseId: git }]);
    await db.delete(courses).where(eq(courses.id, sqlCourse));
    expect(await all()).toEqual([{ member: "ana", course: git }, { member: "budi", course: git }]);
    await db.delete(members).where(eq(members.id, "budi"));
    expect(await all()).toEqual([{ member: "ana", course: git }]);
  });
});

describe("savedBy", () => {
  test("the last saved comes first, with what a row shows, and only one's own", async () => {
    await db.insert(savedCourses).values([
      { memberId: "ana", courseId: git, createdAt: day(5) },
      { memberId: "ana", courseId: sqlCourse, createdAt: day(6) },
      { memberId: "budi", courseId: git, createdAt: day(7) },
    ]);
    await db.insert(chapters).values({ courseId: git, title: "Start", position: 0 });
    await db.insert(lessons).values([false, true].map((empty, position) => ({ chapterId: 1, title: `Lesson ${position}`, position, empty, body: {} })));
    const { courses: list, found, steps } = await savedBy("ana");
    expect([found, steps]).toEqual([2, 1]);
    expect(list).toMatchObject([{ id: sqlCourse, title: "SQL", lessonCount: 0 }, { id: git, title: "Git", author: "Dimas", topic: { name: "Backend" }, lessonCount: 1, savedAt: day(5) }]);
    expect(await titles("budi")).toEqual(["Git"]);
    expect(await savedBy("nobody")).toEqual({ courses: [], found: 0, steps: 1 });
  });

  test("a course that is unpublished or taken off is neither shown nor counted, and is back once it is published again", async () => {
    await db.insert(savedCourses).values([git, draft, unpublished, takenOff].map((courseId) => ({ memberId: "ana", courseId })));
    expect(await savedBy("ana")).toMatchObject({ found: 1, courses: [{ title: "Git" }] });
    await db.update(courses).set({ status: "published" }).where(eq(courses.id, unpublished));
    expect((await titles()).sort()).toEqual(["Git", "Unpublished"]);
  });

  test("20 more with each step, and never more steps than there are", async () => {
    await db.insert(courses).values(Array.from({ length: 41 }, (_, n) => ({ title: `Course ${n}`, ...usual, status: "published" as const, publishedAt: day(1) })));
    await db.insert(savedCourses).values(Array.from({ length: 41 }, (_, n) => ({ memberId: "ana", courseId: 6 + n })));
    const seen = async (asked: number) => (({ courses: list, found, steps }) => [list.length, found, steps])(await savedBy("ana", asked));
    expect(savedPerStep).toBe(20);
    expect([await seen(1), await seen(2), await seen(3), await seen(99), await seen(NaN), await seen(-1), await seen(1.5)]).toEqual([[20, 41, 1], [40, 41, 2], [41, 41, 3], [41, 41, 3], [20, 41, 1], [20, 41, 1], [20, 41, 1]]);
  });
});

describe("/api/my-learning/courses/<course>", () => {
  const call = async (route: typeof PUT, course: string, origin = "http://site.test") => {
    const response = await route(new Request("http://site.test/", { method: "PUT", headers: { origin } }), { params: Promise.resolve({ course }) });
    return [response.status, ((await response.json()) as { why?: string }).why];
  };

  test("saves and removes for the member who asks", async () => {
    expect(await call(PUT, "1")).toEqual([200, undefined]);
    expect(await all()).toEqual([{ member: "ana", course: git }]);
    expect(await call(DELETE, "1")).toEqual([200, undefined]);
    expect(await all()).toEqual([]);
  });

  test("nobody signed in and another site change nothing", async () => {
    await db.insert(savedCourses).values({ memberId: "ana", courseId: git });
    for (const route of [PUT, DELETE]) expect(await call(route, "1", "http://other.test")).toEqual([403, "other-site"]);
    vi.mocked(currentMember).mockResolvedValue(undefined);
    for (const route of [PUT, DELETE]) expect(await call(route, "1")).toEqual([401, "signed-out"]);
    expect(await all()).toEqual([{ member: "ana", course: git }]);
  });

  test("a draft, a course that isn't there and what isn't a number get the same answer", async () => {
    for (const course of ["2", "3", "4", "99", "0", "-1", "abc", "99999999999", ""]) expect(await call(PUT, course), course).toEqual([404, "gone"]);
  });
});

/** Git has the lessons 1 to 4 in two chapters, and 3 is empty. The draft has 5, the unpublished course 6 and SQL 7. */
async function withLessons() {
  await db.insert(chapters).values([
    { courseId: git, title: "Second", position: 1 },
    { courseId: git, title: "First", position: 0 },
    { courseId: draft, title: "Start", position: 0 },
    { courseId: unpublished, title: "Start", position: 0 },
    { courseId: sqlCourse, title: "Start", position: 0 },
  ]);
  const lesson = (chapterId: number, title: string, position = 0, empty = false) => ({ chapterId, title, position, empty, body: {} });
  await db.insert(lessons).values([lesson(1, "Last"), lesson(2, "Two", 1), lesson(2, "Empty", 2, true), lesson(2, "One", 0), lesson(3, "Draft"), lesson(4, "Unpublished"), lesson(5, "Select")]);
}

describe("finished lessons", () => {
  beforeEach(withLessons);
  const marks = () => db.select({ member: finishedLessons.memberId, lesson: finishedLessons.lessonId }).from(finishedLessons).orderBy(finishedLessons.memberId, finishedLessons.lessonId);

  test("a lesson is marked for whoever asks, and its course is saved with it", async () => {
    expect(await finishLesson(ana, 4)).toEqual({ ok: true });
    expect(await finishLesson(budi, 7)).toEqual({ ok: true });
    expect([await finishedIn(ana, git), await finishedIn(ana, sqlCourse), await finishedIn(budi, git)]).toEqual([[4], [], []]);
    expect(await all()).toEqual([{ member: "ana", course: git }, { member: "budi", course: sqlCourse }]);
  });

  test("twice is once, keeps the first day, and doesn't bring back a course that was removed since", async () => {
    await db.insert(finishedLessons).values({ memberId: "ana", lessonId: 4, finishedAt: day(5) });
    expect(await Promise.all([finishLesson(ana, 4), finishLesson(ana, 4)])).toEqual([{ ok: true }, { ok: true }]);
    expect(await db.select().from(finishedLessons)).toEqual([{ memberId: "ana", lessonId: 4, finishedAt: day(5) }]);
    expect(await all()).toEqual([]);
    // Another lesson does: they are in it again.
    await finishLesson(ana, 2);
    expect(await all()).toEqual([{ member: "ana", course: git }]);
  });

  test("a lesson that readers don't see is gone, and nothing is stored", async () => {
    for (const lesson of [3, 5, 6, 99]) expect(await finishLesson(ana, lesson), String(lesson)).toEqual({ ok: false, why: "gone" });
    expect([await marks(), await all()]).toEqual([[], []]);
  });

  test("taking the mark away takes only one's own, and leaves the course saved", async () => {
    for (const who of [ana, budi]) await finishLesson(who, 4);
    for (const lesson of [4, 4, 99]) expect(await unfinishLesson(ana, lesson)).toEqual({ ok: true });
    expect(await marks()).toEqual([{ member: "budi", lesson: 4 }]);
    expect(await isSaved(ana, git)).toBe(true);
  });

  test("removing the course keeps the marks. They go with the lesson and with the member", async () => {
    for (const lesson of [1, 4]) await finishLesson(ana, lesson);
    await finishLesson(budi, 4);
    await unsaveCourse(ana, git);
    expect((await finishedIn(ana, git)).sort()).toEqual([1, 4]);
    await db.delete(lessons).where(eq(lessons.id, 1));
    await db.delete(members).where(eq(members.id, "budi"));
    expect(await marks()).toEqual([{ member: "ana", lesson: 4 }]);
  });

  test("the list says how far they are, and which lesson is next in reading order", async () => {
    const far = async () => (({ lessonCount, finished, next }) => [finished, lessonCount, next && [next.number, next.title, next.id]])((await savedBy("ana")).courses[0]!);
    await saveCourse(ana, git);
    await finishLesson(budi, 4);
    expect(await far()).toEqual([0, 3, [1, "One", 4]]);
    await finishLesson(ana, 4);
    expect(await far()).toEqual([1, 3, [2, "Two", 2]]);
    await finishLesson(ana, 1);
    expect(await far()).toEqual([2, 3, [2, "Two", 2]]);
    await finishLesson(ana, 2);
    expect(await far()).toEqual([3, 3, null]);
    // Its author takes the text out of a lesson: it isn't read any more, so it doesn't count either.
    await db.update(lessons).set({ empty: true }).where(eq(lessons.id, 1));
    expect(await far()).toEqual([2, 2, null]);
  });

  test("the course with the last finished lesson comes first", async () => {
    await db.insert(savedCourses).values([{ memberId: "ana", courseId: git, createdAt: day(5) }, { memberId: "ana", courseId: sqlCourse, createdAt: day(6) }]);
    await db.insert(finishedLessons).values({ memberId: "budi", lessonId: 4, finishedAt: day(9) });
    expect(await titles()).toEqual(["SQL", "Git"]);
    await db.insert(finishedLessons).values({ memberId: "ana", lessonId: 4, finishedAt: day(7) });
    expect(await titles()).toEqual(["Git", "SQL"]);
  });

  test("the address marks and unmarks for the member who asks, and refuses everyone else", async () => {
    const call = async (route: typeof mark, lesson: string, origin = "http://site.test") => (await route(new Request("http://site.test/", { method: "PUT", headers: { origin } }), { params: Promise.resolve({ lesson }) })).status;
    expect(await call(mark, "4")).toBe(200);
    expect(await marks()).toEqual([{ member: "ana", lesson: 4 }]);
    for (const lesson of ["3", "5", "6", "99", "0", "abc", "99999999999"]) expect(await call(mark, lesson), lesson).toBe(404);
    for (const route of [mark, unmark]) expect(await call(route, "4", "http://other.test")).toBe(403);
    vi.mocked(currentMember).mockResolvedValue(undefined);
    for (const route of [mark, unmark]) expect(await call(route, "4")).toBe(401);
    expect(await marks()).toEqual([{ member: "ana", lesson: 4 }]);
    vi.mocked(currentMember).mockResolvedValue(ana);
    expect(await call(unmark, "4")).toBe(200);
    expect(await marks()).toEqual([]);
  });
});

describe("notes", () => {
  beforeEach(withLessons);
  let saves = 0;
  const typed = (text: unknown, revision = 0, save = `save-${++saves}-of-this-test`) => ({ text, revision, save, by: "itself" });
  const rows = () => db.select({ member: lessonNotes.memberId, lesson: lessonNotes.lessonId, text: lessonNotes.text, revision: lessonNotes.revision }).from(lessonNotes).orderBy(lessonNotes.memberId, lessonNotes.lessonId);

  test("a note is for whoever wrote it, and for one lesson", async () => {
    expect(await noteOf(ana, 4)).toEqual({ text: "", revision: 0 });
    expect(await saveNote(ana, 4, typed("Read this twice."))).toEqual({ ok: true, revision: 1 });
    expect(await saveNote(ana, 4, typed("Read this three times.", 1))).toEqual({ ok: true, revision: 2 });
    expect(await saveNote(budi, 4, typed("Mine."))).toEqual({ ok: true, revision: 1 });
    expect([await noteOf(ana, 4), await noteOf(budi, 4), await noteOf(ana, 2)]).toEqual([
      { text: "Read this three times.", revision: 2 },
      { text: "Mine.", revision: 1 },
      { text: "", revision: 0 },
    ]);
    // It isn't a sign that they are in the course, or that they finished anything.
    expect([await all(), await finishedIn(ana, git)]).toEqual([[], []]);
  });

  test("it stays as it was typed, without what the database refuses", async () => {
    await saveNote(ana, 4, typed("  if (a) {\r\n\tb();\r\n\n\n  }  \0\ud800"));
    expect((await noteOf(ana, 4)).text).toBe("  if (a) {\n\tb();\n\n\n  }  ");
    // Nothing to see is no note.
    await saveNote(ana, 4, typed(" \n\u200b ", 1));
    expect(await noteOf(ana, 4)).toEqual({ text: "", revision: 2 });
  });

  test("a second tab never overwrites what the first one saved, also when that was the first note or an emptied one", async () => {
    await saveNote(ana, 4, typed("First tab"));
    expect(await saveNote(ana, 4, typed("Second tab"))).toEqual({ ok: false, why: "changed" });
    await saveNote(ana, 4, typed("", 1));
    expect(await saveNote(ana, 4, typed("Second tab", 1))).toEqual({ ok: false, why: "changed" });
    expect(await saveNote(ana, 4, typed("Second tab", 7))).toEqual({ ok: false, why: "changed" });
    expect(await noteOf(ana, 4)).toEqual({ text: "", revision: 2 });
    // At the same moment only one of them gets in.
    const both = await Promise.all([saveNote(ana, 2, typed("One")), saveNote(ana, 2, typed("Other"))]);
    expect(both.filter(({ ok }) => ok)).toHaveLength(1);
    expect((await noteOf(ana, 2)).revision).toBe(1);
  });

  test("the same save again is fine: only its answer got lost", async () => {
    const save = typed("Once");
    expect([await saveNote(ana, 4, save), await saveNote(ana, 4, save)]).toEqual([{ ok: true, revision: 1 }, { ok: true, revision: 1 }]);
    expect(await rows()).toEqual([{ member: "ana", lesson: 4, text: "Once", revision: 1 }]);
  });

  test("under a lesson that readers don't see, or with something that isn't a note, nothing is stored", async () => {
    for (const lesson of [3, 5, 6, 99]) expect(await saveNote(ana, lesson, typed("Hello")), String(lesson)).toEqual({ ok: false, why: "gone" });
    for (const input of [undefined, {}, typed(5), { ...typed("a"), save: "no" }, { ...typed("a"), revision: -1 }]) expect(await saveNote(ana, 4, input)).toEqual({ ok: false, why: "invalid" });
    expect(await saveNote(ana, 4, typed("a".repeat(5001)))).toEqual({ ok: false, why: "too-long" });
    expect(await rows()).toEqual([]);
    expect(await saveNote(ana, 4, typed("a".repeat(5000)))).toEqual({ ok: true, revision: 1 });
  });

  test("it stays when the course is unpublished, and goes with the lesson and with the member", async () => {
    await saveNote(ana, 4, typed("Four"));
    await saveNote(ana, 2, typed("Two"));
    await saveNote(budi, 2, typed("Budi's"));
    await db.update(courses).set({ status: "unpublished" }).where(eq(courses.id, git));
    expect(await saveNote(ana, 4, typed("Later", 1))).toEqual({ ok: false, why: "gone" });
    expect(await noteOf(ana, 4)).toEqual({ text: "Four", revision: 1 });
    await db.delete(lessons).where(eq(lessons.id, 4));
    await db.delete(members).where(eq(members.id, "budi"));
    expect(await rows()).toEqual([{ member: "ana", lesson: 2, text: "Two", revision: 1 }]);
  });

  test("the address saves for the member who asks, and refuses everyone else", async () => {
    const call = async (lesson: string, input: unknown, origin = "http://site.test") => {
      const answer = await write(new Request("http://site.test/", { method: "PUT", headers: { origin }, body: JSON.stringify(input) }), { params: Promise.resolve({ lesson }) });
      return [answer.status, ((await answer.json()) as { revision?: number }).revision];
    };
    expect(await call("4", typed("Hello"))).toEqual([200, 1]);
    expect((await call("4", typed("Again")))[0]).toBe(409);
    expect((await call("4", typed("a".repeat(5001), 1)))[0]).toBe(422);
    for (const lesson of ["3", "5", "abc", "99999999999"]) expect((await call(lesson, typed("Hello")))[0], lesson).toBe(404);
    expect((await call("4", typed("Hello", 1), "http://other.test"))[0]).toBe(403);
    vi.mocked(currentMember).mockResolvedValue(undefined);
    expect((await call("4", typed("Hello", 1)))[0]).toBe(401);
    expect(await rows()).toEqual([{ member: "ana", lesson: 4, text: "Hello", revision: 1 }]);
  });
});
