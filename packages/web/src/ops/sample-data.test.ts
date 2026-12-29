import { eq } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, expect, test } from "vitest";
import { adminCourses, allTopics, waitingApplications } from "../server/admin";
import { listPublished, notesOf, savedBy } from "../server/courses";
import { useTestDatabase } from "../server/db/for-tests";
import { accounts, lessons, members, savedCourses } from "../server/db/schema";
import { publicMentor } from "../server/mentors";
import { myCourses } from "../server/writing";
import { knownZone } from "../time-zone";

const file = readFileSync(join(import.meta.dirname, "../../sample-data.sql"), "utf8");
const rina = { id: "sample-rina", name: "Rina", image: null, role: "mentor" as const, isAdmin: false };
const sari = { id: "sample-sari", name: "Admin Sari", image: null, role: "student" as const, isAdmin: true };

let database: Awaited<ReturnType<typeof useTestDatabase>>;
beforeAll(async () => {
  database = await useTestDatabase();
  await database.$client.exec(`BEGIN; ${file}; COMMIT;`);
}, 60_000);

test("the made-up members can sign in with the practice server", async () => {
  expect((await database.select().from(accounts)).map((each) => [each.accountId, each.memberId]).sort()).toEqual([
    ["practice-dimas", "sample-dimas"],
    ["practice-rina", "sample-rina"],
    ["practice-sari", "sample-sari"],
    ["practice-wulan", "sample-wulan"],
  ]);
  expect((await database.select().from(members)).every((member) => member.email.endsWith("@example.com"))).toBe(true);
});

test("whoever wrote a course is a mentor. Wulan and the admin are students", async () => {
  const all = await database.select().from(members);
  expect(all.filter((member) => member.role === "student").map((member) => member.name).sort()).toEqual(["Admin Sari", "Wulan"]);
  expect(all.filter((member) => member.role === "mentor").length).toBeGreaterThan(10);
});

test("Wulan waits for an answer", async () => {
  expect((await waitingApplications(sari)).applications.map((one) => one.name)).toEqual(["Wulan"]);
});

test("three mentors have a page, with a time zone and topics that exist, and Dimas has none", async () => {
  const ids = (await database.select().from(members).where(eq(members.role, "mentor"))).map((member) => member.id);
  const pages = (await Promise.all(ids.map((id) => publicMentor(id)))).filter((page) => page !== undefined);
  expect(pages.map((page) => [page.name, page.open, knownZone(page.timeZone), page.topics.length]).sort()).toEqual([["Bayu", false, "Asia/Jakarta", 1], ["Rina", true, "Asia/Jakarta", 2], ["Sekar", true, "Asia/Makassar", 1]]);
});

test("Wulan saved two courses that can be read, and one that can't", async () => {
  expect((await savedBy("sample-wulan")).courses.map((course) => [course.title, course.finished, course.next?.number])).toEqual([["Figma auto layout", 2, 3], ["Responsive layouts with CSS Grid", 0, 1]]);
  expect((await notesOf("sample-wulan")).notes.map((note) => [note.lesson.title, note.text.split("\n")[0], note.bookmarkedAt !== null])).toEqual([["Hug, fill and fixed", "", true], ["Padding and spacing", "Padding is inside the frame, spacing is between the children.", false]]);
  expect(await database.$count(savedCourses)).toBe(3);
});

test("the catalog's numbers are what the page tests count on, without Intro to Git", async () => {
  expect((await listPublished()).total).toBe(29);
  expect((await allTopics(sari)).find((topic) => topic.name === "Other")?.courses).toBe(13);
});

test("Rina has a course in every state, and one with an empty lesson", async () => {
  const mine = await myCourses(rina);
  const states = mine.map((course) => (course.takenOff ? "taken off" : course.status));
  expect([...new Set(states)].sort()).toEqual(["draft", "published", "taken off", "unpublished"]);
  expect(mine[0]!.title).toBe("Animation with CSS");
  expect((await database.select().from(lessons).where(eq(lessons.empty, true))).map((lesson) => lesson.title).sort()).toEqual(["Easing", "The last word"]);
});

test("the admin sees what was taken off", async () => {
  expect((await adminCourses(sari, "published")).courses[0]!.title).toBe("Responsive layouts with CSS Grid");
  expect((await adminCourses(sari, "taken-off")).courses.map((course) => course.title)).toEqual(["Learn all of CSS in one hour", "Win every argument online", "Get rich with spreadsheets"]);
});
