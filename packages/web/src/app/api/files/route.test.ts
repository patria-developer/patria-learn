import { beforeEach, expect, test, vi } from "vitest";
import { limits } from "../../../limits";
import { addFile } from "../../../server/files";
import { currentMember } from "../../../server/member";
import { mostHeld, mostHeldEach, POST } from "./route";

vi.mock("../../../server/settings", () => ({ settings: () => ({ SITE_ADDRESS: "http://site.test" }) }));
vi.mock("../../../server/member", () => ({ currentMember: vi.fn() }));
// Only storing is left out. The check of a file is the real one, for the tests that ask for it.
vi.mock("../../../server/files", async (real) => ({ ...(await real<typeof import("../../../server/files")>()), addFile: vi.fn() }));
const { addFile: realAddFile } = await vi.importActual<typeof import("../../../server/files")>("../../../server/files");

const ana = { id: "ana", name: "Ana", image: null, role: "mentor" as const, isAdmin: false };
const stored = { id: "a".repeat(32), kind: "pdf" as const, bytes: 5 };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(currentMember).mockResolvedValue(ana);
  vi.mocked(addFile).mockResolvedValue(stored);
});

const fromHere = { origin: "http://site.test" };
const post = (body: BodyInit, headers: Record<string, string> = fromHere, query = "?name=notes.pdf") =>
  POST(new Request(`http://site.test/api/files${query}`, { method: "POST", body, headers, duplex: "half" } as RequestInit));
/** The status and the answer. Whatever it is, nothing may keep it. */
const said = async (response: Response) => {
  expect(response.headers.get("cache-control")).toBe("no-store");
  return [response.status, await response.json()];
};

/** A body that arrives in pieces of 1 MB, and notes how many were taken. */
function pieces(amount: number) {
  const taken = { pieces: 0, cancelled: false };
  const stream = new ReadableStream({
    pull(controller) {
      if (taken.pieces === amount) return controller.close();
      taken.pieces++;
      controller.enqueue(new Uint8Array(1_000_000));
    },
    cancel() {
      taken.cancelled = true;
    },
  });
  return { stream, taken };
}

test("a file from this site, by a member, is stored, and the answer says what it is", async () => {
  expect(await said(await post("%PDF-"))).toEqual([200, { id: "a".repeat(32), kind: "pdf", bytes: 5 }]);
  const [member, name, bytes] = vi.mocked(addFile).mock.calls[0]!;
  expect(member).toBe(ana);
  expect(name).toBe("notes.pdf");
  expect(Buffer.from(bytes).toString()).toBe("%PDF-");
});

test("the bytes reach the check as they were sent", async () => {
  const every = Buffer.from(Array.from({ length: 256 }, (_, value) => value));
  await post(every);
  expect(Buffer.from(vi.mocked(addFile).mock.calls[0]![2]).equals(every)).toBe(true);
});

test.each(["notes.pdf", "Lembar kerja 1.PDF", "a&b=c.txt", "50% #1?.md", "a+b.csv", "宿題 🎉.docx", "../../etc/passwd", "x\r\ny.pdf", " "])("the name %j comes from the address", async (name) => {
  await post("bytes", fromHere, `?name=${encodeURIComponent(name)}`);
  expect(vi.mocked(addFile).mock.calls[0]![1]).toBe(name);
});

test("a name in a header or in the body isn't looked at", async () => {
  await post("name=evil.exe", { ...fromHere, "x-file-name": "evil.exe", "content-disposition": 'attachment; filename="evil.exe"' }, "?name=notes.txt&name=second.exe");
  expect(vi.mocked(addFile).mock.calls[0]![1]).toBe("notes.txt");
});

test("a request without an Origin, or from another one, changes nothing", async () => {
  const from = [undefined, "null", "http://evil.example", "https://site.test", "http://site.test:81", "http://site.test.evil.example", "http://sub.site.test", "http://site.test/"];
  for (const origin of from) {
    expect(await said(await post("bytes", origin === undefined ? {} : { origin })), origin).toEqual([403, { problem: "failed" }]);
  }
  expect(addFile).not.toHaveBeenCalled();
  expect(currentMember).not.toHaveBeenCalled();
});

test("nobody signed in: 401", async () => {
  vi.mocked(currentMember).mockResolvedValue(undefined);
  expect(await said(await post("bytes"))).toEqual([401, { problem: "signed-out" }]);
  expect(addFile).not.toHaveBeenCalled();
});

test("a member who isn't a mentor: 403, and nothing of the body is taken in", async () => {
  vi.mocked(currentMember).mockResolvedValue({ ...ana, role: "student", isAdmin: true });
  const { stream, taken } = pieces(5);
  expect(await said(await post(stream, fromHere))).toEqual([403, { problem: "not-mentor" }]);
  // One piece waits in every stream, whether anyone reads it or not.
  expect(taken.pieces).toBeLessThanOrEqual(1);
  expect(addFile).not.toHaveBeenCalled();
});

test("a length that claims too much is refused at once", async () => {
  expect(await said(await post("x", { ...fromHere, "content-length": String(limits.fileBytes + 1) }))).toEqual([413, { problem: "too-big" }]);
  expect(addFile).not.toHaveBeenCalled();
});

test("reading stops once the limit is passed, whatever the length claims", async () => {
  const { stream, taken } = pieces(500);
  expect(await said(await post(stream, { ...fromHere, "content-length": "10" }))).toEqual([413, { problem: "too-big" }]);
  expect(taken.cancelled).toBe(true);
  expect(taken.pieces).toBeLessThan(25);
  expect(addFile).not.toHaveBeenCalled();
});

test("one byte over the limit, sent without a length, is too big", async () => {
  expect(await said(await post(new Uint8Array(limits.fileBytes + 1)))).toEqual([413, { problem: "too-big" }]);
  expect(addFile).not.toHaveBeenCalled();
});

test("exactly the limit gets through", async () => {
  expect(limits.fileBytes).toBe(20_000_000);
  expect((await post(pieces(limits.fileBytes / 1_000_000).stream)).status).toBe(200);
  expect(vi.mocked(addFile).mock.calls[0]![2].byteLength).toBe(limits.fileBytes);
});

test("each refusal has its status", async () => {
  for (const [problem, status] of [["empty", 400], ["too-big", 413], ["not-allowed", 415], ["not-pdf", 415], ["not-docx", 415], ["macros", 415], ["not-text", 415], ["no-space", 409]] as const) {
    vi.mocked(addFile).mockResolvedValue({ problem });
    expect(await said(await post("bytes"))).toEqual([status, { problem }]);
  }
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(addFile).mockRejectedValue(new Error("secret reason"));
  expect(await said(await post("bytes"))).toEqual([500, { problem: "failed" }]);
  vi.mocked(currentMember).mockRejectedValue(new Error("no session store"));
  expect(await said(await post("bytes"))).toEqual([500, { problem: "failed" }]);
});

test("the real check: a missing name, an empty file and a file that isn't what its name says", async () => {
  vi.mocked(addFile).mockImplementation(realAddFile);
  for (const query of ["", "?name=", "?name=notes", "?other=notes.pdf", "?name=.pdf", "?name=notes.exe", "?NAME=notes.pdf"]) {
    expect(await said(await post("%PDF-1.4", fromHere, query)), query).toEqual([415, { problem: "not-allowed" }]);
  }
  expect(await said(await post("", fromHere, "?name=notes.pdf"))).toEqual([400, { problem: "empty" }]);
  expect(await said(await post("", fromHere, ""))).toEqual([400, { problem: "empty" }]);
  expect(await said(await post("<!doctype html>", fromHere, "?name=notes.pdf"))).toEqual([415, { problem: "not-pdf" }]);
  expect(await said(await post("plain text", fromHere, "?name=notes.docx"))).toEqual([415, { problem: "not-docx" }]);
  expect(await said(await post(new Uint8Array([0x63, 0x61, 0x66, 0xe9]), fromHere, "?name=notes.txt"))).toEqual([415, { problem: "not-text" }]);
});

test("only so many are held at once, and their places come free again", async () => {
  let finish = () => {};
  const gate = new Promise<void>((done) => (finish = done));
  vi.mocked(addFile).mockImplementation(async () => (await gate, { problem: "no-space" }));
  let next = 0;
  vi.mocked(currentMember).mockImplementation(async () => ({ ...ana, id: `member ${next++}` }));
  expect(mostHeld).toBe(4);
  const waiting = Array.from({ length: mostHeld }, () => post("bytes"));
  await vi.waitFor(() => expect(addFile).toHaveBeenCalledTimes(mostHeld));
  expect(await said(await post("bytes"))).toEqual([503, { problem: "failed" }]);
  expect(addFile).toHaveBeenCalledTimes(mostHeld);
  finish();
  await Promise.all(waiting);
  expect((await post("bytes")).status).toBe(409);
});

test("one member can't take every place", async () => {
  let finish = () => {};
  const gate = new Promise<void>((done) => (finish = done));
  vi.mocked(addFile).mockImplementation(async () => (await gate, { problem: "no-space" }));
  expect(mostHeldEach).toBe(2);
  const waiting = Array.from({ length: mostHeldEach }, () => post("bytes"));
  await vi.waitFor(() => expect(addFile).toHaveBeenCalledTimes(mostHeldEach));
  expect((await post("bytes")).status).toBe(503);
  vi.mocked(currentMember).mockResolvedValue({ ...ana, id: "budi" });
  waiting.push(post("bytes"));
  await vi.waitFor(() => expect(addFile).toHaveBeenCalledTimes(mostHeldEach + 1));
  finish();
  await Promise.all(waiting);
  vi.mocked(currentMember).mockResolvedValue(ana);
  expect((await post("bytes")).status).toBe(409);
});

test("a place comes free also after a file that was too long, and after one that failed", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (let run = 0; run < mostHeld + 1; run++) expect((await post(pieces(30).stream)).status).toBe(413);
  vi.mocked(addFile).mockRejectedValue(new Error("the storage is gone"));
  for (let run = 0; run < mostHeld + 1; run++) expect((await post("bytes")).status).toBe(500);
  vi.mocked(addFile).mockResolvedValue(stored);
  expect((await post("bytes")).status).toBe(200);
});
