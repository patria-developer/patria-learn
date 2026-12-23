import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { expect, test } from "vitest";
import { settingsProblems } from "./settings";

const example = parseEnv(readFileSync(resolve("deploy/settings.example.env"), "utf8"));
const good: Record<string, string | undefined> = { ...example, S3_SECRET_ACCESS_KEY: "very-secret" };

test("the example file has every setting. Only the passwords are left to fill in", () => {
  expect(settingsProblems(good)).toEqual([]);
  expect(settingsProblems(example)).toEqual(["S3_SECRET_ACCESS_KEY is empty"]);
});

test("a missing or wrong setting is named, without its value", () => {
  const { DATABASE_URL: _, ...rest } = good;
  const problems = settingsProblems({ ...rest, S3_ENDPOINT: "my-secret-host", S3_BUCKET: "No Spaces" });
  expect(problems).toEqual([
    "DATABASE_URL is missing",
    "S3_ENDPOINT must be an address that starts with http:// or https://",
    "S3_BUCKET must be 3 to 63 lowercase letters, numbers, dots or dashes",
  ]);
});
