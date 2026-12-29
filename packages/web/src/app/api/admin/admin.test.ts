import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { useTestDatabase } from "../../../server/db/for-tests";
import { chapters, courses, lessons, members, mentorApplications, topics } from "../../../server/db/schema";
import { currentMember } from "../../../server/member";
import type { Member } from "../../../server/permissions";
import { PUT as answerOne } from "./mentors/applications/[application]/route";
import { DELETE as takeRole, PUT as giveRole } from "./mentors/[member]/route";
import { DELETE as allowAgain, PUT as takeOff } from "./courses/[course]/taken-off/route";
import { DELETE as show, PUT as hide } from "./topics/[topic]/hidden/route";
import { PUT as rename } from "./topics/[topic]/route";
import { POST as add } from "./topics/route";

vi.mock("../../../server/settings", () => ({ settings: () => ({ SITE_ADDRESS: "http://site.test" }) }));
vi.mock("../../../server/member", () => ({ currentMember: vi.fn() }));

const ana: Member = { id: "ana", name: "Ana", image: null, role: "mentor", isAdmin: false };
const sari: Member = { id: "sari", name: "Sari", image: null, role: "student", isAdmin: true };
const words = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Read me" }] }] };

let db: Awaited<ReturnType<typeof useTestDatabase>>;
beforeAll(async () => {
  db = await useTestDatabase();
}, 30_000);

/** Topic 1 shown, topic 2 hidden. Course 1 is published, course 2 was taken off, course 3 too and has since been emptied. */
beforeEach(async () => {
  vi.mocked(currentMember).mockResolvedValue(sari);
  await db.execute(sql`truncate topics, courses, chapters, lessons, members restart identity cascade`);
  await db.insert(topics).values([
    { name: "Backend", position: 10 },
    { name: "Retired", position: 20, hidden: true },
  ]);
  await db.insert(members).values([
    { id: ana.id, name: ana.name, email: "ana@example.com", role: "mentor" },
    { id: sari.id, name: sari.name, email: "sari@example.com" },
    { id: "budi", name: "Budi", email: "budi@example.com" },
  ]);
  await db.insert(mentorApplications).values({ memberId: "budi", headline: "Developer", bio: "I teach", expertise: "SQL" });
  const course = { description: "About", level: "Beginner" as const, topicId: 1, authorId: ana.id, authorName: ana.name, publishedAt: new Date("2026-01-01") };
  const off = { ...course, status: "unpublished" as const, takenOffAt: new Date("2026-02-01") };
  await db.insert(courses).values([
    { ...course, title: "Live", status: "published" },
    { ...off, title: "Off" },
    { ...off, title: "Emptied" },
  ]);
  await db.insert(chapters).values([1, 2, 3].map((courseId) => ({ courseId, title: "One", position: 0 })));
  await db.insert(lessons).values([1, 2, 3].map((chapterId) => ({ chapterId, title: "a", position: 0, body: words, empty: chapterId === 3 })));
});

const everything = async () => ({
  topics: await db.select().from(topics).orderBy(topics.id),
  courses: await db.select().from(courses).orderBy(courses.id),
  members: await db.select().from(members).orderBy(members.id),
  applications: await db.select().from(mentorApplications).orderBy(mentorApplications.id),
});

type Route = (request: Request, props: { params: Promise<{ course: string; topic: string; application: string; member: string }> }) => Promise<Response>;
/** `number` is the one in the address. */
async function call(route: Route, number: string | number = 1, body?: string, origin: string | null = "http://site.test") {
  const request = new Request("http://site.test/api/admin", { method: "POST", body, headers: origin ? { origin } : {} });
  const response = await route(request, { params: Promise.resolve({ course: String(number), topic: String(number), application: String(number), member: String(number) }) });
  return [response.status, ((await response.json()) as { why?: string }).why] as const;
}
const addOne: Route = (request) => add(request);

/** Every address, with what would change something when an admin sends it. */
const addresses: Record<string, [Route, number | string, string?]> = {
  "take a course off": [takeOff, 1],
  "allow a course again": [allowAgain, 2],
  "add a topic": [addOne, 0, '{"name":"Testing"}'],
  "rename a topic": [rename, 1, '{"name":"Servers"}'],
  "hide a topic": [hide, 1],
  "show a topic": [show, 2],
  "answer an application": [answerOne, 1, '{"answer":"approved"}'],
  "give the role": [giveRole, "budi"],
  "take the role away": [takeRole, "ana"],
};

describe.each(Object.entries(addresses))("%s", (name, [route, number, body]) => {
  test("nobody, a member and another site change nothing", async () => {
    // Hiding the only shown topic is refused even for an admin, so there is a second one.
    await db.insert(topics).values({ name: "Design", position: 30 });
    const before = await everything();
    vi.mocked(currentMember).mockResolvedValue(undefined);
    expect(await call(route, number, body)).toEqual([401, "signed-out"]);
    vi.mocked(currentMember).mockResolvedValue(ana);
    expect(await call(route, number, body)).toEqual([403, "not-allowed"]);
    vi.mocked(currentMember).mockResolvedValue(sari);
    for (const origin of [null, "null", "http://evil.example", "https://site.test", "http://site.test.evil.example"]) {
      expect(await call(route, number, body, origin), String(origin)).toEqual([403, "other-site"]);
    }
    expect(await everything()).toEqual(before);
    // The same call, by an admin from this site, does change something.
    expect(await call(route, number, body)).toEqual([200, undefined]);
    expect(await everything()).not.toEqual(before);
  });
});

test("a number that can't be one in the database is gone, also for a member who is refused first", async () => {
  for (const number of ["0", "-1", "abc", "1abc", "1e3", "99999999999", " 1", "999"]) {
    expect((await call(allowAgain, number))[0], number).toBe(404);
    expect((await call(rename, number, '{"name":"Servers"}'))[0], number).toBe(404);
    expect((await call(hide, number))[0], number).toBe(404);
  }
  for (const number of ["0", "-1", "abc", "99999999999", "999"]) expect((await call(answerOne, number, '{"answer":"approved"}'))[0], number).toBe(404);
  for (const id of ["nobody", "", "a b", "'", "\0", "a".repeat(65)]) for (const route of [giveRole, takeRole]) expect((await call(route, id))[0], JSON.stringify(id)).toBe(404);
  vi.mocked(currentMember).mockResolvedValue(ana);
  expect(await call(takeOff, "abc")).toEqual([403, "not-allowed"]);
  expect(await call(answerOne, "abc")).toEqual([403, "not-allowed"]);
  expect(await call(giveRole, "nobody")).toEqual([403, "not-allowed"]);
});

test("each refusal has its own answer, and changes nothing", async () => {
  const before = await everything();
  // Not published any more.
  expect(await call(takeOff, 2)).toEqual([409, "changed"]);
  // Not taken off.
  expect(await call(allowAgain, 1)).toEqual([404, "gone"]);
  for (const body of [undefined, "null", "{}", '{"name":5}', '{"name":"  "}']) expect(await call(addOne, 0, body), body).toEqual([422, "no-name"]);
  expect(await call(addOne, 0, "not json")).toEqual([422, "invalid"]);
  expect(await call(addOne, 0, JSON.stringify({ name: "a".repeat(41) }))).toEqual([422, "too-long"]);
  expect(await call(addOne, 0, '{"name":"backend"}')).toEqual([409, "taken"]);
  expect(await call(rename, 2, '{"name":"BACKEND"}')).toEqual([409, "taken"]);
  for (const body of [undefined, "null", "{}", '{"answer":"maybe"}', JSON.stringify({ answer: "declined", note: "a".repeat(501) })]) expect(await call(answerOne, 1, body), body).toEqual([422, "invalid"]);
  // The only shown topic stays.
  expect(await call(hide, 1)).toEqual([409, "last-one"]);
  expect(await everything()).toEqual(before);
});

test("an application that somebody else answered is said to be changed", async () => {
  expect(await call(answerOne, 1, '{"answer":"declined","note":"Not yet"}')).toEqual([200, undefined]);
  expect(await call(answerOne, 1, '{"answer":"approved"}')).toEqual([409, "changed"]);
  expect((await db.select().from(members).where(sql`id = 'budi'`))[0]!.role).toBe("student");
});
