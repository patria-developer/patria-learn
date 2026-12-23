import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { afterAll, expect, test, vi } from "vitest";
import { ensureSettings, testStack } from "./stack";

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
