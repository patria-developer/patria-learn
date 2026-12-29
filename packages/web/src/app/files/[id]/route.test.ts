import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { useTestDatabase } from "../../../server/db/for-tests";
import { chapters, courses, images, lessons, members, topics } from "../../../server/db/schema";
import { addFile } from "../../../server/files";
import { currentMember } from "../../../server/member";
import { storage as askStorage } from "../../../server/storage";
import { startTestStorage } from "../../../server/storage-for-tests";
import { GET as pictureGET } from "../../images/[id]/route";
import { GET, HEAD } from "./route";

const store = vi.hoisted(() => ({ settings: {} as Record<string, string> }));
vi.mock("../../../server/settings", () => ({ settings: () => store.settings }));
vi.mock("../../../server/member", () => ({ currentMember: vi.fn() }));
// The real one, with a note of how it was asked.
vi.mock("../../../server/storage", async (real) => {
  const all = await real<typeof import("../../../server/storage")>();
  return { ...all, storage: vi.fn(all.storage) };
});

const ana = { id: "ana", name: "Ana", image: null, role: "mentor" as const, isAdmin: false };
const budi = { ...ana, id: "budi", name: "Budi" };
/** A PDF with every value a byte can have in it, so a copy that changes any of them shows. */
const sheet = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.from(Array.from({ length: 256 }, (_, value) => value)), Buffer.from("\n%%EOF\n")]);
let db: Awaited<ReturnType<typeof useTestDatabase>>;
let storage: Awaited<ReturnType<typeof startTestStorage>>;
let file: string;
let course: number;
let lesson: number;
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
  await db.insert(members).values([ana, budi].map(({ id, name }) => ({ id, name, email: `${id}@example.com` })));
  const added = await addFile(ana, "Lembar kerja.pdf", sheet);
  file = (added as { id: string }).id;
  const [made] = await db.insert(courses).values({ title: "C", level: "Beginner", topicId: 1, authorName: "Ana", authorId: "ana", status: "published", publishedAt: new Date() }).returning();
  course = made!.id;
  const [chapter] = await db.insert(chapters).values({ courseId: course, title: "One", position: 0 }).returning();
  const [written] = await db.insert(lessons).values({ chapterId: chapter!.id, title: "L", position: 0, body: { type: "doc" }, images: [file] }).returning();
  lesson = written!.id;
});

type Asked = { headers?: Record<string, string>; id?: string; name?: string; query?: string };
const ask = (handler: typeof GET, { headers = {}, id = file, name, query = name === undefined ? "" : `?name=${encodeURIComponent(name)}` }: Asked = {}) =>
  handler(new Request(`http://site.test/files/${id}${query}`, { headers }), { params: Promise.resolve({ id }) });
const unpublish = () => db.update(courses).set({ status: "unpublished" }).where(eq(courses.id, course));
const letter = (one: string) => one.repeat(32);
/** A row and stored bytes that are already there, shown by the published lesson. */
async function there(id: string, kind: string | null, bytes: Buffer, member = ana) {
  await db.insert(images).values({ id, memberId: member.id, width: kind === null ? 1 : 0, height: kind === null ? 1 : 0, bytes: bytes.length, kind });
  storage.files.set(id, bytes);
  await db.update(lessons).set({ images: sql`array_append(${lessons.images}, ${id})` }).where(eq(lessons.id, lesson));
  return id;
}
const isGone = async (response: Response) => expect([response.status, response.headers.get("cache-control"), response.headers.get("etag"), response.headers.get("content-disposition"), await response.text()]).toEqual([404, "no-store", null, null, ""]);

test("a file of a published course comes as a download, byte for byte, with headers that keep it one", async () => {
  const response = await ask(GET, { name: "Lembar kerja" });
  expect(response.status).toBe(200);
  expect(Buffer.from(await response.arrayBuffer()).equals(sheet)).toBe(true);
  expect(Object.fromEntries(response.headers)).toEqual({
    "cache-control": "private, no-cache",
    "content-disposition": `attachment; filename="Lembar kerja.pdf"; filename*=UTF-8''Lembar%20kerja.pdf`,
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'; sandbox",
    "content-type": "application/pdf",
    "cross-origin-resource-policy": "same-origin",
    etag: `"${file}"`,
    "x-content-type-options": "nosniff",
  });
});

test.each([
  ["pdf", "application/pdf", sheet],
  ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", Buffer.from("PK\x03\x04 a document, as it was sent \0\xff", "latin1")],
  ["txt", "text/plain; charset=utf-8", Buffer.from("Selamat pagi\r\nمرحبا\n")],
  ["md", "text/markdown; charset=utf-8", Buffer.from("\ufeff# <script>alert(1)</script>\n")],
  ["csv", "text/csv; charset=utf-8", Buffer.from("nama,jumlah\r\nAna,=1+1\r\n")],
])("a %s is sent as %s, never to be shown in the page", async (kind, type, bytes) => {
  const id = await there(letter("b"), kind, bytes);
  for (const handler of [GET, HEAD]) {
    const response = await ask(handler, { id, name: "Tugas" });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(type);
    expect(response.headers.get("content-disposition")).toBe(`attachment; filename="Tugas.${kind}"; filename*=UTF-8''Tugas.${kind}`);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toBe("default-src 'none'; frame-ancestors 'none'; sandbox");
    expect(response.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    expect(Buffer.from(await response.arrayBuffer()).equals(handler === GET ? bytes : Buffer.alloc(0))).toBe(true);
  }
});

test.each([
  [undefined, `filename="file.pdf"; filename*=UTF-8''file.pdf`],
  ["", `filename="file.pdf"; filename*=UTF-8''file.pdf`],
  ["   ", `filename="file.pdf"; filename*=UTF-8''file.pdf`],
  ["Lembar kerja.PDF", `filename="Lembar kerja.pdf"; filename*=UTF-8''Lembar%20kerja.pdf`],
  ["setup.exe", `filename="setup.exe.pdf"; filename*=UTF-8''setup.exe.pdf`],
  ["page.html", `filename="page.html.pdf"; filename*=UTF-8''page.html.pdf`],
  ["宿題 1", `filename="__ 1.pdf"; filename*=UTF-8''%E5%AE%BF%E9%A1%8C%201.pdf`],
  ["../../etc/passwd", `filename="etc passwd.pdf"; filename*=UTF-8''etc%20passwd.pdf`],
  ['x"\r\nSet-Cookie: stolen=1', `filename="x Set-Cookie stolen=1.pdf"; filename*=UTF-8''x%20Set-Cookie%20stolen%3D1.pdf`],
  ["a&b=c#d+e%20f", `filename="a&b=c#d+e_20f.pdf"; filename*=UTF-8''a%26b%3Dc%23d%2Be%2520f.pdf`],
  // An emoji where the name is cut: kept whole or left out, never half, which no header can carry.
  [`${"a".repeat(99)}😀 more`, `filename="${"a".repeat(99)}__.pdf"; filename*=UTF-8''${"a".repeat(99)}%F0%9F%98%80.pdf`],
  [`${"a".repeat(100)}😀 more`, `filename="${"a".repeat(100)}.pdf"; filename*=UTF-8''${"a".repeat(100)}.pdf`],
  [".pdf", `filename="file.pdf"; filename*=UTF-8''file.pdf`],
  ["invoice\u202efdp.exe", `filename="invoice fdp.exe.pdf"; filename*=UTF-8''invoice%20fdp.exe.pdf`],
])("asked for as %j, the download is called %s", async (name, called) => {
  const response = await ask(GET, { name });
  expect([response.status, response.headers.get("content-disposition")]).toEqual([200, `attachment; ${called}`]);
  expect(response.headers.get("set-cookie")).toBeNull();
  expect(Buffer.from(await response.arrayBuffer()).equals(sheet)).toBe(true);
});

test("only the first name asked for counts, and nothing else in the address changes what is sent", async () => {
  const response = await ask(GET, { query: "?name=one&name=two&type=text/html&inline=1&kind=txt" });
  expect(response.headers.get("content-disposition")).toBe(`attachment; filename="one.pdf"; filename*=UTF-8''one.pdf`);
  expect(response.headers.get("content-type")).toBe("application/pdf");
});

test("a file of 3 MB arrives whole", async () => {
  const large = Buffer.alloc(3_000_000);
  for (let at = 0; at < large.length; at++) large[at] = (at * 31 + (at >> 8)) % 251;
  const id = await there(letter("c"), "docx", large);
  const response = await ask(GET, { id });
  expect(Buffer.from(await response.arrayBuffer()).equals(large)).toBe(true);
});

test("the file is handed on as it comes from the storage, so a reader on a slow line isn't cut off after 5 seconds", async () => {
  vi.mocked(askStorage).mockClear();
  await (await ask(GET)).arrayBuffer();
  await ask(HEAD);
  // What that does to a slow download is tried in the storage's own tests.
  expect(vi.mocked(askStorage).mock.calls).toEqual([["GET", file, undefined, { passedOn: true }], ["HEAD", file, undefined, { passedOn: true }]]);
});

test("a browser that has it is told so, until the course is unpublished", async () => {
  for (const tag of [`"${file}"`, `W/"${file}"`, `"other", "${file}"`]) {
    const response = await ask(GET, { headers: { "if-none-match": tag }, name: "Lembar kerja" });
    expect([response.status, await response.text()], tag).toEqual([304, ""]);
    expect([response.headers.get("etag"), response.headers.get("cache-control")]).toEqual([`"${file}"`, "private, no-cache"]);
  }
  for (const tag of ['"other"', file, `"${file}`, `"${letter("0")}"`, "*"]) expect((await ask(GET, { headers: { "if-none-match": tag } })).status, tag).toBe(200);
  await unpublish();
  await isGone(await ask(GET, { headers: { "if-none-match": `"${file}"` } }));
  await isGone(await ask(HEAD, { headers: { "if-none-match": `"${file}"` } }));
  await isGone(await ask(HEAD));
});

test("only its member gets it then, and nobody else is told it's unchanged", async () => {
  await unpublish();
  vi.mocked(currentMember).mockResolvedValue(ana);
  const response = await ask(GET);
  expect([response.status, response.headers.get("cache-control"), response.headers.get("etag")]).toEqual([200, "private, no-cache", `"${file}"`]);
  expect(Buffer.from(await response.arrayBuffer()).equals(sheet)).toBe(true);
  expect((await ask(GET, { headers: { "if-none-match": `"${file}"` } })).status).toBe(304);
  vi.mocked(currentMember).mockResolvedValue(budi);
  await isGone(await ask(GET, { headers: { "if-none-match": `"${file}"` } }));
  await isGone(await ask(GET));
  vi.mocked(currentMember).mockResolvedValue({ ...budi, isAdmin: true });
  await isGone(await ask(GET));
});

test("a file that no lesson shows yet is its member's alone, and a stranger isn't told it's there", async () => {
  const draft = (await addFile(ana, "draft.txt", Buffer.from("not yet"))) as { id: string };
  await isGone(await ask(GET, { id: draft.id }));
  await isGone(await ask(HEAD, { id: draft.id }));
  await isGone(await ask(GET, { id: draft.id, headers: { "if-none-match": `"${draft.id}"` } }));
  vi.mocked(currentMember).mockResolvedValue(budi);
  await isGone(await ask(GET, { id: draft.id }));
  vi.mocked(currentMember).mockResolvedValue(ana);
  expect(await (await ask(GET, { id: draft.id })).text()).toBe("not yet");
});

test("HEAD says the same without fetching the file", async () => {
  const got = await ask(GET, { name: "Lembar kerja" });
  await got.arrayBuffer();
  storage.asked.length = 0;
  const response = await ask(HEAD, { name: "Lembar kerja" });
  expect([response.status, await response.text()]).toEqual([200, ""]);
  expect(Object.fromEntries(response.headers)).toEqual(Object.fromEntries(got.headers));
  expect(storage.asked).toEqual([`HEAD ${file}`]);
});

test("a picture's id isn't a file, also not its member's own", async () => {
  const picture = await there(letter("d"), null, Buffer.from("RIFF a picture"));
  for (const member of [undefined, ana, budi]) {
    vi.mocked(currentMember).mockResolvedValue(member);
    await isGone(await ask(GET, { id: picture }));
    await isGone(await ask(HEAD, { id: picture, name: "picture.pdf" }));
  }
  expect((await pictureGET(new Request(`http://site.test/images/${picture}`), { params: Promise.resolve({ id: picture }) })).status).toBe(200);
});

test("the address for pictures doesn't show a file, also not to its member", async () => {
  for (const member of [undefined, ana]) {
    vi.mocked(currentMember).mockResolvedValue(member);
    const response = await pictureGET(new Request(`http://site.test/images/${file}`), { params: Promise.resolve({ id: file }) });
    expect([response.status, response.headers.get("content-type"), await response.text()]).toEqual([404, null, ""]);
  }
});

test("a row of a kind this version doesn't know isn't there", async () => {
  const later = await there(letter("e"), "epub", Buffer.from("a later kind"));
  vi.mocked(currentMember).mockResolvedValue(ana);
  await isGone(await ask(GET, { id: later }));
});

test.each(["0".repeat(32), "", "x", "..", "a".repeat(31), "a".repeat(33), "A".repeat(32), "%00", "a".repeat(31) + "\0", "0' or 1=1 --", "g".repeat(32)])("the id %j isn't there", async (id) => {
  vi.mocked(currentMember).mockResolvedValue(ana);
  await isGone(await ask(GET, { id }));
  await isGone(await ask(HEAD, { id }));
});

test("a row whose stored file is gone is a 404", async () => {
  storage.files.clear();
  await isGone(await ask(GET, { name: "Lembar kerja" }));
  await isGone(await ask(HEAD));
});

test("a storage that fails is an error, not an empty download", async () => {
  storage.when.fail = "GET";
  await expect(ask(GET)).rejects.toThrow("answered 500");
});

test("when it isn't clear who asks, a published file still comes and a draft one doesn't", async () => {
  vi.mocked(currentMember).mockRejectedValue(new Error("no session store"));
  expect((await ask(GET)).status).toBe(200);
  await unpublish();
  await isGone(await ask(GET));
});
