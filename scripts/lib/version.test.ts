import { expect, test } from "vitest";
import { nextVersion, versionsOf, versionToRelease } from "./version";

const tags = ["v0.9.0", "v0.10.2", "v0.2.0"];

test("the versions are the number tags, newest first by number and not by letter", () => {
  expect(versionsOf([...tags, "v2", "v1.0.0-beta", "vnext", "x1.2.3", ""])).toEqual(["0.10.2", "0.9.0", "0.2.0"]);
});

test.each([
  ["patch", "0.10.3"],
  ["minor", "0.11.0"],
  ["major", "1.0.0"],
])("%s counts up from the newest tag", (word, version) => {
  expect(nextVersion(word, tags)).toEqual({ version });
});

test.each(["patch", "minor", "major"])("before the first version, %s gives 0.1.0", (word) => {
  expect(nextVersion(word, [])).toEqual({ version: "0.1.0", first: true });
  // A tag that isn't a version doesn't make it the second one.
  expect(nextVersion(word, ["vnext"])).toEqual({ version: "0.1.0", first: true });
});

test("a number is taken as it is when it is newer than the last tag", () => {
  expect(nextVersion("0.11.0", tags)).toEqual({ version: "0.11.0", first: false });
  expect(nextVersion("3.0.0", tags)).toEqual({ version: "3.0.0", first: false });
  expect(nextVersion("0.1.0", [])).toEqual({ version: "0.1.0", first: true });
});

test.each([
  ["0.10.2", "is made already"],
  ["0.10.1", "0.10.2 is the newest version"],
  ["0.9.5", "0.10.2 is the newest version"],
  ["0.2.0", "0.10.2 is the newest version"],
])("%s is refused, because it isn't newer", (number, why) => {
  expect(nextVersion(number, tags).problem).toContain(why);
});

test.each(["", "latest", "back", "1.2", "v1.2.3", "1.2.3.4", "1.2.x", "--yes"])('"%s" is no version to make', (word) => {
  expect(nextVersion(word, tags).problem).toContain("bun run cut patch");
});

test("latest is the newest version, and a number has to be made already", () => {
  expect(versionToRelease("latest", tags)).toEqual({ version: "0.10.2" });
  expect(versionToRelease("0.9.0", tags)).toEqual({ version: "0.9.0" });
  expect(versionToRelease("0.2.0", tags)).toEqual({ version: "0.2.0" });
});

test("a number without a tag is refused, and says how to make it", () => {
  expect(versionToRelease("0.11.0", tags).problem).toBe("Version 0.11.0 isn't made yet. Make it with: bun run cut 0.11.0");
  expect(versionToRelease("0.1.0", []).problem).toContain("isn't made yet");
  expect(versionToRelease("latest", []).problem).toContain("There is no version yet");
  expect(versionToRelease("latest", ["vnext"]).problem).toContain("There is no version yet");
});

test.each(["", "patch", "1.2", "v0.9.0", "newest"])('"%s" is no version to put online', (word) => {
  expect(versionToRelease(word, tags).problem).toContain("Say which version");
});
