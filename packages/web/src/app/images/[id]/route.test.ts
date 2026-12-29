import { eq, sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { useTestDatabase } from "../../../server/db/for-tests";
import { chapters, courses, lessons, members, topics } from "../../../server/db/schema";
import { addImage } from "../../../server/images";
import { currentMember } from "../../../server/member";
import { startTestStorage } from "../../../server/storage-for-tests";
import { GET, HEAD } from "./route";

const store = vi.hoisted(() => ({ settings: {} as Record<string, string> }));
vi.mock("../../../server/settings", () => ({ settings: () => store.settings }));
vi.mock("../../../server/member", () => ({ currentMember: vi.fn() }));

const ana = { id: "ana", name: "Ana", image: null, role: "mentor" as const, isAdmin: false };
let db: Awaited<ReturnType<typeof useTestDatabase>>;
let storage: Awaited<ReturnType<typeof startTestStorage>>;
let picture: string;
let course: number;
beforeAll(async () => {
  storage = await startTestStorage();
  Object.assign(store.settings, storage.settings);
  db = await useTestDatabase();
}, 30_000);
afterAll(() => storage.stop());
beforeEach(async () => {
  vi.mocked(currentMember).mockReset().mockResolvedValue(undefined);
  storage.reset();
  await db.execute(sql`truncate topics, courses, chapters, lessons, members, images restart identity cascade`);
  await db.insert(topics).values({ name: "Design", position: 10 });
  await db.insert(members).values({ id: "ana", name: "Ana", email: "ana@example.com" });
  const added = await addImage(ana, await sharp({ create: { width: 9, height: 9, channels: 3, background: "black" } }).png().toBuffer());
  picture = (added as { id: string }).id;
  const [made] = await db.insert(courses).values({ title: "C", level: "Beginner", topicId: 1, authorName: "Ana", authorId: "ana", status: "published", publishedAt: new Date() }).returning();
  course = made!.id;
  const [chapter] = await db.insert(chapters).values({ courseId: course, title: "One", position: 0 }).returning();
  await db.insert(lessons).values({ chapterId: chapter!.id, title: "L", position: 0, body: { type: "doc" }, images: [picture] });
});

const ask = (handler: typeof GET, headers: Record<string, string> = {}, id = picture) =>
  handler(new Request(`http://site.test/images/${id}`, { headers }), { params: Promise.resolve({ id }) });
const unpublish = () => db.update(courses).set({ status: "unpublished" }).where(eq(courses.id, course));

test("a picture of a published course, with headers that keep it a picture", async () => {
  const response = await ask(GET);
  expect(response.status).toBe(200);
  expect(Buffer.from(await response.arrayBuffer())).toEqual(storage.files.get(picture));
  expect(Object.fromEntries(response.headers)).toEqual({
    "cache-control": "private, no-cache",
    "content-disposition": `inline; filename="${picture}.webp"`,
    "content-length": String(storage.files.get(picture)!.length),
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
    "content-type": "image/webp",
    "cross-origin-resource-policy": "same-origin",
    etag: `"${picture}"`,
    "x-content-type-options": "nosniff",
  });
});

test("a browser that has it is told so, until the course is unpublished", async () => {
  for (const tag of [`"${picture}"`, `W/"${picture}"`, `"other", "${picture}"`]) {
    const response = await ask(GET, { "if-none-match": tag });
    expect([response.status, await response.text()], tag).toEqual([304, ""]);
  }
  expect((await ask(GET, { "if-none-match": '"other"' })).status).toBe(200);
  await unpublish();
  const after = await ask(GET, { "if-none-match": `"${picture}"` });
  expect([after.status, after.headers.get("etag"), after.headers.get("cache-control")]).toEqual([404, null, "no-store"]);
  expect((await ask(HEAD)).status).toBe(404);
});

test("only its member sees it then, and nobody else is told it's unchanged", async () => {
  await unpublish();
  vi.mocked(currentMember).mockResolvedValue(ana);
  const response = await ask(GET);
  expect([response.status, response.headers.get("cache-control"), response.headers.get("etag")]).toEqual([200, "private, no-cache", `"${picture}"`]);
  expect((await ask(GET, { "if-none-match": `"${picture}"` })).status).toBe(304);
  vi.mocked(currentMember).mockResolvedValue({ ...ana, id: "budi" });
  expect((await ask(GET, { "if-none-match": `"${picture}"` })).status).toBe(404);
});

test("HEAD says the same without fetching the file", async () => {
  storage.asked.length = 0;
  const response = await ask(HEAD);
  expect([response.status, await response.text(), response.headers.get("content-type")]).toEqual([200, "", "image/webp"]);
  expect(storage.asked).toEqual([`HEAD ${picture}`]);
});

test("a file that is gone, or an id that isn't there, is a 404", async () => {
  expect((await ask(GET, {}, "0".repeat(32))).status).toBe(404);
  storage.files.clear();
  expect((await ask(GET)).status).toBe(404);
  expect((await ask(HEAD)).status).toBe(404);
});

test("when it isn't clear who asks, a published picture still shows and a draft one doesn't", async () => {
  vi.mocked(currentMember).mockRejectedValue(new Error("no session store"));
  expect((await ask(GET)).status).toBe(200);
  await unpublish();
  expect((await ask(GET)).status).toBe(404);
});
