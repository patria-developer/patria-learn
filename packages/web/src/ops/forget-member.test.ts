import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { useTestDatabase } from "../server/db/for-tests";
import { accounts, chapters, courses, images, lessons, members, sessions, topics, verifications } from "../server/db/schema";
import { startTestStorage } from "../server/storage-for-tests";
import { forgetMember } from "./forget-member";

const store = vi.hoisted(() => ({ settings: {} as Record<string, string> }));
vi.mock("../server/settings", () => ({ settings: () => store.settings }));

let db: Awaited<ReturnType<typeof useTestDatabase>>;
let storage: Awaited<ReturnType<typeof startTestStorage>>;
beforeAll(async () => {
  storage = await startTestStorage();
  Object.assign(store.settings, storage.settings);
  db = await useTestDatabase();
  vi.spyOn(console, "error").mockImplementation(() => {});
}, 60_000);
afterAll(() => storage.stop());

const picture = (id: string, memberId: string) => ({ id, memberId, width: 1, height: 1, bytes: 1_500_000 });

beforeEach(async () => {
  storage.reset();
  await db.execute(sql`truncate topics, courses, chapters, lessons, members, images, sessions, accounts, verifications restart identity cascade`);
  await db.insert(topics).values({ name: "Design", position: 10 });
  await db.insert(members).values([
    { id: "ana", name: "Ana", email: "ana@example.com" },
    { id: "budi", name: "Budi", email: "budi@example.com" },
  ]);
  for (const [memberId, status, title] of [["ana", "published", "Colour"], ["ana", "draft", "Type"], ["budi", "published", "Shape"]] as const) {
    const [course] = await db.insert(courses).values({ title, level: "Beginner", topicId: 1, authorId: memberId, authorName: memberId, status, publishedAt: status === "published" ? new Date() : null }).returning();
    const [chapter] = await db.insert(chapters).values({ courseId: course!.id, title: "One", position: 1 }).returning();
    await db.insert(lessons).values({ chapterId: chapter!.id, title: "First", position: 1, body: {} });
  }
  await db.insert(images).values([picture("a1", "ana"), picture("a2", "ana"), picture("b1", "budi")]);
  for (const id of ["a1", "a2", "b1"]) storage.files.set(id, Buffer.from(id));
  for (const id of ["ana", "budi"]) {
    await db.insert(sessions).values({ id, token: id, memberId: id, expiresAt: new Date("2030-01-01") });
    await db.insert(accounts).values({ id, accountId: id, providerId: "google", memberId: id });
  }
});

const everything = async () => ({
  members: (await db.select().from(members)).map((row) => row.id).sort(),
  courses: (await db.select().from(courses)).map((row) => row.title).sort(),
  chapters: (await db.select().from(chapters)).length,
  lessons: (await db.select().from(lessons)).length,
  images: (await db.select().from(images)).map((row) => row.id).sort(),
  sessions: (await db.select().from(sessions)).map((row) => row.id).sort(),
  accounts: (await db.select().from(accounts)).map((row) => row.id).sort(),
  files: [...storage.files.keys()].sort(),
});
const onlyBudi = { members: ["budi"], courses: ["Shape"], chapters: 1, lessons: 1, images: ["b1"], sessions: ["budi"], accounts: ["budi"], files: ["b1"] };

test("without --yes it shows what would go and deletes nothing", async () => {
  const before = await everything();
  const said = await forgetMember("Ana@Example.com");
  expect(said).toContain("Member: Ana <ana@example.com>");
  expect(said).toContain("- Colour (published)");
  expect(said).toContain("- Type (draft)");
  expect(said).toContain("Pictures: 2, 3.0 MB");
  expect(said).toContain("Nothing was deleted");
  expect(said).toContain("up to 30 days");
  expect(await everything()).toEqual(before);
});

test("with --yes the member and all of theirs go, and nobody else's", async () => {
  const said = await forgetMember("ana@example.com", "--yes");
  expect(said).toContain("Deleted.");
  expect(said).toContain("up to 30 days");
  expect(await everything()).toEqual(onlyBudi);
  expect(await db.select().from(verifications)).toEqual([]);
});

test("an unknown address and a wrong option are refused", async () => {
  await expect(forgetMember("nobody@example.com", "--yes")).rejects.toThrow("No member has the address nobody@example.com");
  await expect(forgetMember("ana", "--yes")).rejects.toThrow("Run it as");
  await expect(forgetMember("ana@example.com", "-y")).rejects.toThrow("Run it as");
  expect((await everything()).members).toEqual(["ana", "budi"]);
});

test("files go after the rows, and running it again after a failure finishes it", async () => {
  let rowsWhenFirstFileWent: number | undefined;
  storage.when.on = async (method) => {
    if (method === "DELETE") rowsWhenFirstFileWent ??= (await db.select().from(images)).length;
  };
  storage.when.fail = "DELETE";
  await expect(forgetMember("ana@example.com", "--yes")).rejects.toThrow("Run the same command again");
  expect(rowsWhenFirstFileWent).toBe(1);
  expect(await everything()).toEqual({ ...onlyBudi, files: ["a1", "a2", "b1"] });

  delete storage.when.fail;
  expect(await forgetMember("ana@example.com")).toContain("Add --yes");
  expect(await forgetMember("ana@example.com", "--yes")).toContain("Finished");
  expect(await everything()).toEqual(onlyBudi);
  expect(await db.select().from(verifications)).toEqual([]);
  await expect(forgetMember("ana@example.com", "--yes")).rejects.toThrow("No member");
});

test("a member without courses or pictures", async () => {
  await db.insert(members).values({ id: "cita", name: "Cita", email: "cita@example.com" });
  const said = await forgetMember("cita@example.com", "--yes");
  expect(said).toContain("Courses: 0");
  expect((await everything()).members).toEqual(["ana", "budi"]);
});
