import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, rmSync, symlinkSync } from "node:fs";
import { request } from "node:http";
import { resolve } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

let server: ChildProcess;
let port = 0;
const link = resolve("docs/test-link");

beforeAll(async () => {
  mkdirSync("docs", { recursive: true });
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
});

/** Sends the path exactly as written. fetch() would clean up ".." first. */
const get = (path: string) =>
  new Promise<{ status: number; body: string }>((done, fail) => {
    request({ host: "127.0.0.1", port, path }, (response) => {
      let body = "";
      response.on("data", (part) => (body += part));
      response.on("end", () => done({ status: response.statusCode!, body }));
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
  "/D:%5cprojects%5cpackage.json",
  "/test-link/docs-server.ts",
  "/test-link/",
  "/%00",
  "/%",
  "/nothing-here.md",
])("never leaves the docs folder: %s", async (path) => {
  const { status, body } = await get(path);
  expect(status).toBe(404);
  expect(body).not.toMatch(/workspaces|Bun\.serve|fonts/);
});
