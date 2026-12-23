import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { expect, test } from "vitest";
import { settingsProblems } from "./settings";

const example = parseEnv(readFileSync(resolve("deploy/settings.example.env"), "utf8"));
const good: Record<string, string | undefined> = { ...example, S3_SECRET_ACCESS_KEY: "very-secret", AUTH_SECRET: "a".repeat(32) };

test("the example file has every setting. Only the passwords are left to fill in", () => {
  expect(settingsProblems(good)).toEqual([]);
  expect(settingsProblems(example)).toEqual(["S3_SECRET_ACCESS_KEY is empty", "AUTH_SECRET must be 32 characters or more"]);
});

test.each(["http://127.0.0.1:4100/", "https://learn.example.org/learn", "learn.example.org", "HTTPS://Learn.example.org"])("the site's address is only the start of one: %s", (SITE_ADDRESS) => {
  expect(settingsProblems({ ...good, SITE_ADDRESS })).toEqual([expect.stringMatching(/^SITE_ADDRESS must/)]);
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

test("search engines stay out unless the file says yes, and the contact address may be empty", () => {
  const { OPEN_TO_SEARCH: _, CONTACT_EMAIL: __, ...old } = good;
  // A server.env from before these two settings still works.
  expect(settingsProblems(old)).toEqual([]);
  expect(example).toMatchObject({ OPEN_TO_SEARCH: "no", CONTACT_EMAIL: "" });
  expect(settingsProblems({ ...good, OPEN_TO_SEARCH: "yes", CONTACT_EMAIL: "help@example.org" })).toEqual([]);
  expect(settingsProblems({ ...good, OPEN_TO_SEARCH: "true", CONTACT_EMAIL: "ask me" })).toEqual(["OPEN_TO_SEARCH must be yes or no", "CONTACT_EMAIL must be an email address, or empty"]);
});
