import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { version } from "../server/health";
import { smoke } from "./smoke";

/** A site that works. Each test breaks one thing. */
const good = (): Record<string, { status: number; body: string }> => ({
  "/api/health": { status: 200, body: JSON.stringify({ ok: true, version, database: true, images: true }) },
  "/": { status: 200, body: '<main data-page="catalog">' },
  "/kit": { status: 200, body: '<main data-page="kit">' },
});
let site = good();
let server: Server;
let address = "";

beforeAll(async () => {
  server = createServer((request, response) => {
    const { status, body } = site[request.url!] ?? { status: 404, body: "" };
    response.writeHead(status).end(body);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());
beforeEach(() => void (site = good()));

const health = (change: object) => ({ status: 200, body: JSON.stringify({ ok: true, version, database: true, images: true, ...change }) });

test("a site that works passes, and the answer names what was opened", async () => {
  await expect(smoke(`${address}/`, 0)).resolves.toBe(`Version ${version} answers, and / and /kit work.`);
});

test.each([
  ["another version answers", "/api/health", health({ version: "0.0.1" }), "answers as version 0.0.1"],
  ["the database doesn't work", "/api/health", health({ database: false }), "the database doesn't work"],
  ["the image storage doesn't work", "/api/health", health({ images: false }), "the image storage doesn't work"],
  ["the health page isn't ours", "/api/health", { status: 502, body: "<html>" }, "answered 502 without a health report"],
  ["the catalog says 200 but has no data", "/", { status: 200, body: "<main>" }, "/ opened, but didn't show the catalog page"],
  ["a page answers with an error", "/kit", { status: 500, body: '<main data-page="kit">' }, "/kit answered 500"],
])("it fails when %s", async (_, path, answer, words) => {
  site[path] = answer;
  await expect(smoke(address, 0)).rejects.toThrow(words);
});

test("it fails when nothing answers", async () => {
  await expect(smoke("http://127.0.0.1:1", 0)).rejects.toThrow("/ didn't answer");
});
