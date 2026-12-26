import { expect, test } from "vitest";
import { imagesAt, releaseArgs, whyNotFetched } from "./image";

test.each([
  "https://github.com/Patria-Developer/Patria-Learn.git",
  "https://github.com/patria-developer/patria-learn",
  "https://github.com/patria-developer/patria-learn/",
  "https://someone@github.com/patria-developer/patria-learn.git",
  "git@github.com:patria-developer/patria-learn.git",
  "git@github.com:patria-developer/patria-learn\n",
])("the images of %j are on ghcr.io, in small letters", (remote) => {
  expect(imagesAt(remote)).toBe("ghcr.io/patria-developer/patria-learn");
});

test("a dot in the name of a repository stays", () => {
  expect(imagesAt("git@github.com:o/r.js.git")).toBe("ghcr.io/o/r.js");
});

test.each(["", "https://gitlab.com/o/r.git", "git@example.com:o/r.git", "https://github.com/o", "https://github.com.example/o/r", "D:\\somewhere\\repo", "/home/someone/repo"])(
  "%j isn't an address on GitHub",
  (remote) => {
    expect(imagesAt(remote)).toBeUndefined();
  },
);

test("PATRIA_IMAGES wins over the address, also without one", () => {
  expect(imagesAt("https://github.com/o/r", "127.0.0.1:5000/a/b/")).toBe("127.0.0.1:5000/a/b");
  expect(imagesAt("", "127.0.0.1:5000/a/b")).toBe("127.0.0.1:5000/a/b");
  expect(imagesAt("https://github.com/o/r", "")).toBe("ghcr.io/o/r");
});

test.each([
  [["0.1.0"], { wanted: "0.1.0", yes: false, buildHere: false }],
  [["latest", "--yes", "--build-here"], { wanted: "latest", yes: true, buildHere: true }],
  [["--build-here", "0.1.0"], { wanted: "0.1.0", yes: false, buildHere: true }],
  [["back", "--build-here"], { wanted: "back", yes: false, buildHere: true }],
  [["--yes"], { wanted: "", yes: true, buildHere: false }],
])("%j is read", (args, read) => {
  expect(releaseArgs(args)).toEqual(read);
});

test.each([
  ["failed to resolve reference \"ghcr.io/o/r:9.9.9\": ghcr.io/o/r:9.9.9: not found", "no such image"],
  ["manifest unknown", "no such image"],
  ["error from registry: denied", "docker login ghcr.io"],
  ["unauthorized: authentication required", "docker login ghcr.io"],
  // What ghcr.io answers for a private package, to nobody and to a sign-in that may not read it.
  ["unexpected status from HEAD request to https://ghcr.io/v2/o/r/manifests/0.1.0: 403 Forbidden", "make the package public"],
  ["Head \"https://127.0.0.1:1/v2/\": dial tcp 127.0.0.1:1: connect: connection refused", "can't be reached"],
  ["dial tcp: lookup nowhere.invalid on 8.8.8.8:53: no such host", "can't be reached"],
  ["no space left on device", "Docker couldn't do it"],
])("Docker's %j is said in plain words", (said, why) => {
  expect(whyNotFetched(said)).toContain(why);
});

test("a refusal names the image store to sign in to, also another one than GitHub's", () => {
  expect(whyNotFetched("denied", "127.0.0.1:5000/o/r")).toContain("docker login 127.0.0.1:5000)");
  expect(whyNotFetched("denied", "ghcr.io/o/r")).toContain("docker login ghcr.io)");
});
