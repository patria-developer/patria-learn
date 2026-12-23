import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { version } from "../server/health";
import { smoke } from "./smoke";

/** A site that works. Each test breaks one thing. */
const good = (): Record<string, { status: number; body: string }> => ({
  "/api/health": { status: 200, body: JSON.stringify({ ok: true, version, database: true, images: true }) },
  "/": { status: 200, body: '<main data-page="catalog"><a href="/courses/2-git">Git</a><a href="/courses/1-css">CSS</a>' },
  "/kit": { status: 200, body: '<main data-page="kit">' },
  "/courses/2-git": { status: 200, body: '<main data-page="course"><a href="/courses/2-git/5-start">Start</a><a href="/courses/2-git/6-next">Next</a>' },
  "/courses/2-git/5-start": { status: 200, body: '<main data-page="lesson">' },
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
  await expect(smoke(`${address}/`, 0)).resolves.toBe(`Version ${version} answers, and /, /kit, /courses/2-git and /courses/2-git/5-start work.`);
});

test.each([
  ["there is no course", "/", '<main data-page="catalog">', "and / and /kit work. There was no course to open."],
  ["the course has no lesson", "/courses/2-git", '<main data-page="course">', "and /, /kit and /courses/2-git work. /courses/2-git had no lesson to open."],
])("it passes and says so when %s", async (_, path, body, words) => {
  site[path] = { status: 200, body };
  await expect(smoke(address, 0)).resolves.toBe(`Version ${version} answers, ${words}`);
});

test.each([
  ["another version answers", "/api/health", health({ version: "0.0.1" }), "answers as version 0.0.1"],
  ["the database doesn't work", "/api/health", health({ database: false }), "the database doesn't work"],
  ["the image storage doesn't work", "/api/health", health({ images: false }), "the image storage doesn't work"],
  ["the health page isn't ours", "/api/health", { status: 502, body: "<html>" }, "answered 502 without a health report"],
  ["the catalog says 200 but has no data", "/", { status: 200, body: "<main>" }, "/ opened, but didn't show the catalog page"],
  ["a page answers with an error", "/kit", { status: 500, body: '<main data-page="kit">' }, "/kit answered 500"],
  ["the first course link leads to an error", "/courses/2-git", { status: 404, body: '<main data-page="course">' }, "/courses/2-git answered 404"],
  ["the course page has no data", "/courses/2-git", { status: 200, body: "<main>" }, "/courses/2-git opened, but didn't show the course page"],
  ["the first lesson link leads to an error", "/courses/2-git/5-start", { status: 500, body: "" }, "/courses/2-git/5-start answered 500"],
  ["the lesson page has no data", "/courses/2-git/5-start", { status: 200, body: "<main>" }, "/courses/2-git/5-start opened, but didn't show the lesson page"],
])("it fails when %s", async (_, path, answer, words) => {
  site[path] = answer;
  await expect(smoke(address, 0)).rejects.toThrow(words);
});

test("it fails when nothing answers", async () => {
  await expect(smoke("http://127.0.0.1:1", 0)).rejects.toThrow("/ didn't answer");
});
