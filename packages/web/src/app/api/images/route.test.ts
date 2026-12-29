import { beforeEach, expect, test, vi } from "vitest";
import { limits } from "../../../limits";
import { addImage } from "../../../server/images";
import { currentMember } from "../../../server/member";
import { mostHeld, mostHeldEach, POST } from "./route";

vi.mock("../../../server/settings", () => ({ settings: () => ({ SITE_ADDRESS: "http://site.test" }) }));
vi.mock("../../../server/member", () => ({ currentMember: vi.fn() }));
vi.mock("../../../server/images", () => ({ addImage: vi.fn() }));

const ana = { id: "ana", name: "Ana", image: null, role: "mentor" as const, isAdmin: false };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(currentMember).mockResolvedValue(ana);
  vi.mocked(addImage).mockResolvedValue({ id: "a".repeat(32), width: 2, height: 3 });
});

const post = (body: BodyInit, headers: Record<string, string> = { origin: "http://site.test" }) =>
  POST(new Request("http://site.test/api/images", { method: "POST", body, headers, duplex: "half" } as RequestInit));
const said = async (response: Response) => [response.status, await response.json()];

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

test("a picture from this site, by a member, is stored", async () => {
  expect(await said(await post("bytes"))).toEqual([200, { id: "a".repeat(32), width: 2, height: 3 }]);
  expect(vi.mocked(addImage).mock.calls[0]![0]).toBe(ana);
  expect(Buffer.from(vi.mocked(addImage).mock.calls[0]![1]).toString()).toBe("bytes");
});

test("a request without an Origin, or from another one, changes nothing", async () => {
  const from = [undefined, "null", "http://evil.example", "https://site.test", "http://site.test:81", "http://site.test.evil.example", "http://sub.site.test", "http://site.test/"];
  for (const origin of from) {
    expect(await said(await post("bytes", origin === undefined ? {} : { origin })), origin).toEqual([403, { problem: "failed" }]);
  }
  expect(addImage).not.toHaveBeenCalled();
});

test("nobody signed in: 401", async () => {
  vi.mocked(currentMember).mockResolvedValue(undefined);
  expect(await said(await post("bytes"))).toEqual([401, { problem: "signed-out" }]);
  expect(addImage).not.toHaveBeenCalled();
});

test("a member who isn't a mentor: 403, and nothing of the body is taken in", async () => {
  vi.mocked(currentMember).mockResolvedValue({ ...ana, role: "student", isAdmin: true });
  const { stream, taken } = pieces(5);
  expect(await said(await post(stream, { origin: "http://site.test" }))).toEqual([403, { problem: "not-mentor" }]);
  // One piece waits in every stream, whether anyone reads it or not.
  expect(taken.pieces).toBeLessThanOrEqual(1);
  expect(addImage).not.toHaveBeenCalled();
});

test("a length that claims too much is refused at once", async () => {
  expect(await said(await post("x", { origin: "http://site.test", "content-length": String(limits.imageBytes + 1) }))).toEqual([413, { problem: "too-big" }]);
});

test("reading stops once the limit is passed, whatever the length claims", async () => {
  const { stream, taken } = pieces(500);
  expect(await said(await post(stream, { origin: "http://site.test", "content-length": "10" }))).toEqual([413, { problem: "too-big" }]);
  expect(taken.cancelled).toBe(true);
  expect(taken.pieces).toBeLessThan(15);
  expect(addImage).not.toHaveBeenCalled();
});

test("exactly the limit gets through", async () => {
  expect((await post(pieces(limits.imageBytes / 1_000_000).stream)).status).toBe(200);
  expect(vi.mocked(addImage).mock.calls[0]![1].byteLength).toBe(limits.imageBytes);
});

test("each refusal has its status", async () => {
  for (const [problem, status] of [["too-big", 413], ["not-a-picture", 415], ["no-space", 409]] as const) {
    vi.mocked(addImage).mockResolvedValue({ problem });
    expect(await said(await post("bytes"))).toEqual([status, { problem }]);
  }
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(addImage).mockRejectedValue(new Error("secret reason"));
  expect(await said(await post("bytes"))).toEqual([500, { problem: "failed" }]);
});

test("only so many are held at once, and their places come free again", async () => {
  let finish = () => {};
  const gate = new Promise<void>((done) => (finish = done));
  vi.mocked(addImage).mockImplementation(async () => (await gate, { problem: "no-space" }));
  let next = 0;
  vi.mocked(currentMember).mockImplementation(async () => ({ ...ana, id: `member ${next++}` }));
  const waiting = Array.from({ length: mostHeld }, () => post("bytes"));
  await vi.waitFor(() => expect(addImage).toHaveBeenCalledTimes(mostHeld));
  expect(await said(await post("bytes"))).toEqual([503, { problem: "failed" }]);
  finish();
  await Promise.all(waiting);
  expect((await post("bytes")).status).toBe(409);
});

test("one member can't take every place", async () => {
  let finish = () => {};
  const gate = new Promise<void>((done) => (finish = done));
  vi.mocked(addImage).mockImplementation(async () => (await gate, { problem: "no-space" }));
  const waiting = Array.from({ length: mostHeldEach }, () => post("bytes"));
  await vi.waitFor(() => expect(addImage).toHaveBeenCalledTimes(mostHeldEach));
  expect((await post("bytes")).status).toBe(503);
  vi.mocked(currentMember).mockResolvedValue({ ...ana, id: "budi" });
  waiting.push(post("bytes"));
  await vi.waitFor(() => expect(addImage).toHaveBeenCalledTimes(mostHeldEach + 1));
  finish();
  await Promise.all(waiting);
  vi.mocked(currentMember).mockResolvedValue(ana);
  expect((await post("bytes")).status).toBe(409);
});
