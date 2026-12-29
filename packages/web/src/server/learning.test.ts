import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { DELETE, PUT } from "../app/api/my-learning/courses/[course]/route";
import { savedBy, savedPerStep } from "./courses";
import { useTestDatabase } from "./db/for-tests";
import { chapters, courses, lessons, members, savedCourses, topics } from "./db/schema";
import { isSaved, saveCourse, unsaveCourse } from "./learning";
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
  await db.execute(sql`truncate members, topics, courses, saved_courses restart identity cascade`);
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
