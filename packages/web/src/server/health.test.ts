import { createServer, type Server } from "node:net";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test, vi } from "vitest";

/** A database that lets you in and then never answers, like one that froze. */
let frozen: Server;
let health: typeof import("./health").health;
beforeAll(async () => {
  frozen = createServer((line) => {
    // "You're in" and "ask away", in the language of Postgres.
    line.once("data", () => line.write(Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 0, 0x5a, 0, 0, 0, 5, 0x49])));
    line.on("error", () => {});
  });
  await new Promise<void>((done) => frozen.listen(0, "127.0.0.1", done));
  vi.stubEnv("DATABASE_URL", `postgres://patria:test@127.0.0.1:${(frozen.address() as AddressInfo).port}/patria`);
  for (const [name, value] of Object.entries({ S3_ENDPOINT: "http://127.0.0.1:1", S3_REGION: "x", S3_BUCKET: "images", S3_ACCESS_KEY_ID: "x", S3_SECRET_ACCESS_KEY: "x" })) vi.stubEnv(name, value);
  vi.spyOn(console, "error").mockImplementation(() => {});
  // Here, so that loading it on a busy PC doesn't count as waiting for the database.
  ({ health } = await import("./health"));
}, 30_000);
afterAll(() => void frozen.close());

test("a frozen database is a problem within seconds, not an endless wait", { timeout: 9_000 }, async () => {
  expect(await health()).toMatchObject({ ok: false, database: false, images: false });
});
