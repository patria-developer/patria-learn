import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { afterAll, expect, test, vi } from "vitest";
import { ensureSettings, serverStack, testStack } from "./stack";

const folder = mkdtempSync(join(tmpdir(), "patria-settings-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
vi.spyOn(console, "log").mockImplementation(() => {});
const file = join(folder, testStack.settings);
const read = () => parseEnv(readFileSync(file, "utf8"));

test("a new settings file has its own address and random passwords", () => {
  ensureSettings(testStack, folder);
  expect(read()).toMatchObject({ WEB_ADDRESS: testStack.address, S3_BUCKET: "images" });
  expect(read().POSTGRES_PASSWORD).toMatch(/^[0-9a-f]{48}$/);
  expect(read().POSTGRES_PASSWORD).not.toBe(read().S3_SECRET_ACCESS_KEY);
  expect(read().AUTH_SECRET).toMatch(/^[0-9a-f]{48}$/);
  expect(read().AUTH_SECRET).not.toBe(read().POSTGRES_PASSWORD);
});

test("a copy for tests signs in with the practice server, at its own address", () => {
  expect(read()).toMatchObject({ SITE_ADDRESS: `http://${testStack.address}`, SIGN_IN_ISSUER: "http://practice:4130", GOOGLE_CLIENT_ID: "practice", ADMIN_EMAILS: "sari@practice.example" });
});

test("the copy that stands in for the server never gets the practice sign-in", () => {
  ensureSettings(serverStack, folder);
  const server = parseEnv(readFileSync(join(folder, serverStack.settings), "utf8"));
  expect(server).toMatchObject({ SITE_ADDRESS: "http://127.0.0.1:4200", SIGN_IN_ISSUER: "https://accounts.google.com", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", ADMIN_EMAILS: "" });
  expect(serverStack.files).toEqual(["compose.yml"]);
});

test("a settings file from before sign-in gets everything sign-in needs", () => {
  const before = read();
  writeFileSync(file, readFileSync(file, "utf8").replace(/^(SITE_ADDRESS|AUTH_SECRET|SIGN_IN_ISSUER|GOOGLE_CLIENT_ID|GOOGLE_CLIENT_SECRET|ADMIN_EMAILS)=.*\n/gm, ""));
  ensureSettings(testStack, folder);
  const { AUTH_SECRET, ...rest } = read();
  const { AUTH_SECRET: old, ...expected } = before;
  expect(rest).toEqual(expected);
  expect(AUTH_SECRET).toMatch(/^[0-9a-f]{48}$/);
  expect(AUTH_SECRET).not.toBe(old);
});

test("an older settings file gets only what is new, and keeps the rest", () => {
  const before = read();
  writeFileSync(file, readFileSync(file, "utf8").replace(/^S3_REGION=.*\n/m, "").replace("S3_BUCKET=images", "S3_BUCKET=mine"));
  ensureSettings(testStack, folder);
  expect(read()).toEqual({ ...before, S3_BUCKET: "mine" });
  const text = readFileSync(file, "utf8");
  ensureSettings(testStack, folder);
  expect(readFileSync(file, "utf8")).toBe(text);
});
