import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { version } from "../server/health";
import { smoke } from "./smoke";

/** A site that works. Each test breaks one thing. */
const toSignIn = "/sign-in?next=%2Fmy-courses%2F1%2Fcover";
const good = (): Record<string, { status: number; body: string; location?: string }> => ({
  "/api/health": { status: 200, body: JSON.stringify({ ok: true, version, database: true, images: true }) },
  "/": { status: 200, body: '<main data-page="catalog"><a href="/courses/2-git">Git</a><a href="/courses/1-css">CSS</a>' },
  "/kit": { status: 200, body: '<main data-page="kit">' },
  "/privacy": { status: 200, body: '<main data-page="privacy">' },
  "/sign-in": {
    status: 200,
    body: '<main data-page="sign-in"><form action="" method="POST"><input type="hidden" name="$ACTION_ID_ab12"/><input type="hidden" name="next" value="/"/><button>Continue with Google</button></form>',
  },
  "/courses/2-git": { status: 200, body: '<main data-page="course"><a href="/courses/2-git/5-start">Start</a><a href="/courses/2-git/6-next">Next</a>' },
  "/courses/2-git/5-start": { status: 200, body: '<main data-page="lesson">' },
  "/my-courses/1/cover": { status: 307, body: "", location: toSignIn },
});
let site = good();
let server: Server;
let address = "";
const visitors = "https://learn.example.org";
/** Where pressing the button leads, and what the site was sent. */
let leadsTo = "";
let pressed: { host?: string; origin?: string; body: string } | undefined;

beforeAll(async () => {
  server = createServer(async (request, response) => {
    if (request.method === "POST") {
      let text = "";
      for await (const chunk of request) text += chunk;
      pressed = { host: request.headers.host, origin: request.headers.origin, body: text };
      return void response.writeHead(303, { location: leadsTo }).end();
    }
    const { status, body, location } = site[request.url!] ?? { status: 404, body: "" };
    response.writeHead(status, location ? { location } : {}).end(body);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());
beforeEach(() => {
  site = good();
  site["/.well-known/openid-configuration"] = { status: 200, body: JSON.stringify({ authorization_endpoint: `${address}/authorize` }) };
  leadsTo = `${address}/authorize?state=1`;
  pressed = undefined;
  vi.stubEnv("SITE_ADDRESS", visitors);
  vi.stubEnv("SIGN_IN_ISSUER", address);
  vi.stubEnv("GOOGLE_CLIENT_ID", "an-id");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "a-secret");
});

const health = (change: object) => ({ status: 200, body: JSON.stringify({ ok: true, version, database: true, images: true, ...change }) });

test("a site that works passes, and the answer names what was opened", async () => {
  await expect(smoke(`${address}/`, 0)).resolves.toBe(`Version ${version} answers, and /, /kit, /sign-in, /privacy, /courses/2-git and /courses/2-git/5-start work. The sign-in button leads to the sign-in server.`);
});

test.each([
  ["there is no course", "/", '<main data-page="catalog">', "and /, /kit, /sign-in and /privacy work. There was no course to open. The sign-in button leads to the sign-in server."],
  ["the course has no lesson", "/courses/2-git", '<main data-page="course">', "and /, /kit, /sign-in, /privacy and /courses/2-git work. /courses/2-git had no lesson to open. The sign-in button leads to the sign-in server."],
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

test("the button is pressed as a browser at the site's own address would", async () => {
  await smoke(address, 0);
  expect(pressed).toMatchObject({ host: "learn.example.org", origin: visitors });
  expect(pressed!.body).toContain('name="$ACTION_ID_ab12"');
  expect(pressed!.body).toContain('name="next"\r\n\r\n/\r\n');
});

test("without a key from Google it passes, says so, and presses nothing", async () => {
  vi.stubEnv("GOOGLE_CLIENT_ID", "");
  site["/sign-in"] = { status: 200, body: '<main data-page="sign-in">' };
  await expect(smoke(address, 0)).resolves.toContain("Signing in isn't set up");
  expect(pressed).toBeUndefined();
});

test.each([
  ["the sign-in page has no button", () => void (site["/sign-in"] = { status: 200, body: '<main data-page="sign-in">' }), "/sign-in has no button to sign in with"],
  ["the button leads back to the site", () => void (leadsTo = "/sign-in?error=unreachable"), "doesn't lead to the sign-in server, but to /sign-in"],
  ["the sign-in server doesn't name its addresses", () => void (site["/.well-known/openid-configuration"] = { status: 500, body: "" }), "answered 500 without its addresses"],
  ["a members' page opens for a visitor", () => void (site["/my-courses/1/cover"] = { status: 200, body: '<main data-page="cover">' }), "/my-courses/1/cover answered 200 instead of sending a visitor to"],
])("it fails when %s", async (_, breaks, words) => {
  breaks();
  await expect(smoke(address, 0)).rejects.toThrow(words);
});
