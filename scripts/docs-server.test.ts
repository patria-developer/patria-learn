import { type ChildProcess, spawn } from "node:child_process";
import { rmSync, symlinkSync, writeFileSync } from "node:fs";
import { type IncomingHttpHeaders, request } from "node:http";
import { resolve } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

let server: ChildProcess;
let port = 0;
const link = resolve("docs/test-link");
const hidden = resolve("docs/.test-hidden.md");

beforeAll(async () => {
  rmSync(link, { force: true });
  writeFileSync(hidden, "fonts");
  symlinkSync(resolve("scripts"), link, "junction");
  server = spawn("bun", ["scripts/docs-server.ts"], { env: { ...process.env, DOCS_PORT: "0" } });
  port = await new Promise<number>((done, fail) => {
    server.stdout!.on("data", (text) => {
      const found = /:(\d+)\//.exec(String(text));
      if (found) done(Number(found[1]));
    });
    server.on("exit", () => fail(new Error("the docs server stopped")));
  });
});
afterAll(() => {
  server.kill();
  rmSync(link, { force: true });
  rmSync(hidden, { force: true });
});

/** Sends the path exactly as written. fetch() would clean up ".." first. */
const get = (path: string) =>
  new Promise<{ status: number; body: string; headers: IncomingHttpHeaders }>((done, fail) => {
    request({ host: "127.0.0.1", port, path }, (response) => {
      let body = "";
      response.on("data", (part) => (body += part));
      response.on("end", () => done({ status: response.statusCode!, body, headers: response.headers }));
    })
      .on("error", fail)
      .end();
  });

test.each([
  ["/", "To do"],
  ["/progress.md", "Doing"],
  ["/architecture.md", "Page addresses"],
  ["/decisions/", "Build against standards"],
  ["/next-release/", "small note per change"],
  ["/planning/", "building plan"],
  ["/planning/patria-plan.html", "Migration rules"],
])("shows %s", async (path, words) => {
  const { status, body } = await get(path);
  expect(status).toBe(200);
  expect(body).toContain(words);
});

test.each([
  "/../package.json",
  "/..%2fpackage.json",
  "/%2e%2e/package.json",
  "/..%5cpackage.json",
  "/decisions/../../package.json",
  "/decisions/..%5c..%5cpackage.json",
  "//package.json",
  "/C:/Windows/win.ini",
  `/${resolve("package.json").replaceAll("\\", "%5c")}`,
  "/test-link/docs-server.ts",
  "/test-link/",
  "/.test-hidden.md",
  "/%00",
  "/%",
  "/nothing-here.md",
])("never leaves the docs folder: %s", async (path) => {
  const { status, body } = await get(path);
  expect(status).toBe(404);
  expect(body).not.toMatch(/workspaces|Bun\.serve|fonts/);
});

test.each(["/decisions", "//evil.example%2f..%2fdecisions", "/%0d%0a/..%2fdecisions"])("a folder without its slash leads to that folder, never elsewhere: %s", async (path) => {
  const { status, headers, body } = await get(path);
  expect(status).toBe(302);
  expect(headers.location).toBe("/decisions/");
  expect(body).toBe("");
});

test.each(["//", "//decisions//"])("the list of a folder links only to the docs: %s", async (path) => {
  const { status, body } = await get(path);
  expect(status).toBe(200);
  // "//name" would be another website.
  expect(body).not.toContain('href="//');
});

test("a script in the Markdown doesn't run", async () => {
  expect((await get("/")).headers["content-security-policy"]).toBe("script-src 'none'");
});
