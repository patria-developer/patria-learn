import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { storage } from "./storage";

const store = vi.hoisted(() => ({ settings: {} as Record<string, string> }));
vi.mock("./settings", () => ({ settings: () => store.settings }));

/** An image storage that answers the way each test tells it to, and notes what it was asked. */
let answer: (request: IncomingMessage, response: ServerResponse) => void = () => {};
const asked: { method?: string; url?: string; signed?: string }[] = [];
const server = createServer((request, response) => {
  asked.push({ method: request.method, url: request.url, signed: request.headers.authorization });
  answer(request, response);
});
beforeAll(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  Object.assign(store.settings, { S3_ENDPOINT: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, S3_REGION: "us-east-1", S3_BUCKET: "images", S3_ACCESS_KEY_ID: "test", S3_SECRET_ACCESS_KEY: "test" });
});
afterAll(() => {
  server.closeAllConnections();
  return new Promise((done) => server.close(done));
});
afterEach(() => {
  vi.useRealTimers();
  asked.length = 0;
});

/** Something a test waits for, and the way to let it happen. */
function gate() {
  let open = () => {};
  const opened = new Promise<void>((done) => (open = done));
  return { open, opened };
}
/** Only the clock that `storage` sets is in the test's hands. The connection itself runs as always. */
const holdTheClock = () => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
const file = Buffer.from(Array.from({ length: 200_000 }, (_, at) => (at * 31) % 251));

test("a request is signed and goes to the file's place in the bucket", async () => {
  answer = (_, response) => response.writeHead(200).end("stored bytes");
  const got = await storage("GET", "0123abcd");
  expect([got.status, await got.text()]).toEqual([200, "stored bytes"]);
  const handed = await storage("GET", "0123abcd", undefined, { passedOn: true });
  expect([handed.status, await handed.text()]).toEqual([200, "stored bytes"]);
  expect(asked).toEqual([
    { method: "GET", url: "/images/0123abcd", signed: expect.stringMatching(/^AWS4-HMAC-SHA256 Credential=test\//) },
    { method: "GET", url: "/images/0123abcd", signed: expect.stringMatching(/^AWS4-HMAC-SHA256 Credential=test\//) },
  ]);
});

test("handed on: a file that takes a minute to read arrives whole", async () => {
  const rest = gate();
  answer = async (_, response) => {
    response.writeHead(200, { "content-length": file.length });
    response.write(file.subarray(0, 1000));
    await rest.opened;
    response.end(file.subarray(1000));
  };
  holdTheClock();
  const got = await storage("GET", "slow", undefined, { passedOn: true });
  expect(got.status).toBe(200);
  // Long after the storage's 5 seconds, the reader is still taking the file.
  vi.advanceTimersByTime(60_000);
  rest.open();
  expect(Buffer.from(await got.arrayBuffer()).equals(file)).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

test("handed on: a storage that doesn't start to answer within 5 seconds is given up on", async () => {
  const arrived = gate();
  const done = gate();
  answer = async (_, response) => {
    arrived.open();
    await done.opened;
    response.writeHead(200).end("too late");
  };
  holdTheClock();
  let ended: unknown = "still waiting";
  const asking = storage("GET", "never", undefined, { passedOn: true }).then(
    () => (ended = "answered"),
    (error: unknown) => (ended = error),
  );
  await arrived.opened;
  vi.advanceTimersByTime(4_999);
  await new Promise((soon) => setImmediate(soon));
  expect(ended).toBe("still waiting");
  vi.advanceTimersByTime(1);
  await asking;
  expect(ended).toMatchObject({ name: "TimeoutError", message: "The image storage took too long to answer." });
  done.open();
});

test("handed on: an answer that the storage refuses comes back as it is, and the clock is let go", async () => {
  answer = (_, response) => response.writeHead(404).end();
  holdTheClock();
  for (const method of ["GET", "HEAD"] as const) expect((await storage(method, "gone", undefined, { passedOn: true })).status).toBe(404);
  expect(vi.getTimerCount()).toBe(0);
});
