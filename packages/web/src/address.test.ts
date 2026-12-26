import { expect, test } from "vitest";
import { authorFrom, catalogPath, coursePath, filePath, idFrom, imagePath, lessonPath, safeNext, signInPath } from "./address";

test.each([
  ["Intro to Git", "/courses/12-intro-to-git"],
  ["3 ways to name a branch", "/courses/12-3-ways-to-name-a-branch"],
  ["2024", "/courses/12-2024"],
  ["Café à la crème", "/courses/12-cafe-a-la-creme"],
  ["Ｇｉｔ", "/courses/12-git"],
  ["Git 入門", "/courses/12-git"],
  ["日本語", "/courses/12"],
  ["Привет", "/courses/12"],
  ["!?&", "/courses/12"],
  ["😀", "/courses/12"],
  ["", "/courses/12"],
  ["--- Git ---", "/courses/12-git"],
  ["../../admin?x=1#y", "/courses/12-admin-x-1-y"],
  ["%00", "/courses/12-00"],
  ["a".repeat(300), `/courses/12-${"a".repeat(60)}`],
  // The cut falls right after a space.
  [`${"a".repeat(59)} end`, `/courses/12-${"a".repeat(59)}`],
  ["\ud83d", "/courses/12"],
])("the address of %j", (title, path) => {
  expect(coursePath({ id: 12, title })).toBe(path);
});

test("whatever is in a title, the address is plain letters and gives the number back", () => {
  const wrong: string[] = [];
  for (let code = 0; code < 0x20000; code++) {
    const path = coursePath({ id: 12, title: `x${String.fromCodePoint(code)}7` });
    if (!/^\/courses\/12-[a-z0-9]+(-[a-z0-9]+)*$/.test(path) || idFrom(path.split("/")[2]) !== 12) wrong.push(`${code.toString(16)}: ${path}`);
  }
  expect(wrong).toEqual([]);
});

test("a lesson's address holds the numbers of both", () => {
  const path = lessonPath({ id: 12, title: "Intro to Git" }, { id: 34, title: "1. Your first commit" });
  expect(path).toBe("/courses/12-intro-to-git/34-1-your-first-commit");
  expect(path.split("/").slice(2).map(idFrom)).toEqual([12, 34]);
  expect(lessonPath({ id: 12, title: "入門" }, { id: 34, title: "" })).toBe("/courses/12/34");
});

test.each([
  ["12", 12],
  ["12-", 12],
  ["12-intro-to-git", 12],
  ["12-old-title", 12],
  ["12-3-ways", 12],
  ["12-%E5%85%A5", 12],
  ["2147483647", 2147483647],
])("%j is number %d", (part, id) => {
  expect(idFrom(part)).toBe(id);
});

test.each([
  undefined, "", "-", "-1", "0", "0-x", "012", "012-x", "12abc", "12_x", "12 ", " 12", "12\n", "+12", "1.5", "1e3", "0x1f", "１２", "abc", "abc-12", "NaN",
  "2147483648", "9999999999", "99999999999", "99999999999-x", "9".repeat(400), "%00", "12%00", "..%2f", "%E0%A4%A", "12\0",
])("%j is not a number of ours", (part) => {
  expect(idFrom(part)).toBeUndefined();
});

test("the catalog's address only says what was picked", () => {
  expect(catalogPath()).toBe("/");
  expect(catalogPath({ topic: undefined, q: "", page: 1 })).toBe("/");
  expect(catalogPath({ topic: 2 })).toBe("/?topic=2");
  expect(catalogPath({ topic: 2, q: "git", page: 3 })).toBe("/?topic=2&q=git&page=3");
  expect(catalogPath({ topic: 2, level: "Beginner", sort: "title" })).toBe("/?topic=2&level=beginner&sort=title");
  // The newest come first anyway, but not in a search.
  expect(catalogPath({ sort: "newest" })).toBe("/");
  expect(catalogPath({ q: "git", sort: "newest" })).toBe("/?q=git&sort=newest");
  for (const page of [0, -1, NaN]) expect(catalogPath({ page }), String(page)).toBe("/");
});

test.each(["a b", "a&topic=9", "50% #1?", "c++", "'\"\\", "入門 😀", "é"])("a search for %j reads back the same", (q) => {
  expect(new URL(catalogPath({ q, page: 2 }), "http://x").searchParams.get("q")).toBe(q);
});

test.each([
  ["/", "/"],
  ["/my-courses", "/my-courses"],
  ["/my-courses/4/9?x=1#y", "/my-courses/4/9?x=1#y"],
  ["/courses/1-über uns", "/courses/1-%C3%BCber%20uns"],
  ["/%2Fevil.example", "/%2Fevil.example"],
])("after signing in, %s on this site is where it leads", (next, to) => {
  expect(safeNext(next)).toBe(to);
});

test.each([
  "//evil.example",
  "/\\evil.example",
  "https://evil.example",
  "evil.example",
  "javascript:alert(1)",
  "/\t/evil",
  "/%09/evil",
  "/%0d%0aSet-Cookie:x",
  "/%5Cevil.example",
  "/.//evil.example",
  "/a/..//evil.example",
  "/%2e%2e//evil.example",
  "/%",
  "",
  undefined,
  null,
  ["/a", "/b"],
  7,
])("%j leads to the catalog, never off the site", (next) => {
  expect(safeNext(next)).toBe("/");
});

test("the sign-in page keeps where someone wanted to go", () => {
  expect(signInPath("/my-courses/4?a=b&c=d")).toBe("/sign-in?next=%2Fmy-courses%2F4%3Fa%3Db%26c%3Dd");
  expect(signInPath("//evil.example")).toBe("/sign-in");
  expect(signInPath()).toBe("/sign-in");
});

test("a member's courses have an address of their own, which goes with the filters", () => {
  expect(catalogPath({ author: "aB3-_x" })).toBe("/?author=aB3-_x");
  expect(catalogPath({ author: "aB3", topic: 2, level: "Beginner", q: "git", sort: "title", page: 2 })).toBe("/?author=aB3&topic=2&level=beginner&q=git&sort=title&page=2");
});

test.each(["k3JdP0qLmZ9xVbN2sT7yWcR4hF8gA1eU", "ana", "a_b-c", "a".repeat(64)])("%j can name a member", (value) => {
  expect(authorFrom(value)).toBe(value);
});

test.each([undefined, "", " ", "ana@example.com", "a b", "ana\0", "ana\n", "a/b", "a%00", "'", "é", "a".repeat(65)])("%j names nobody", (value) => {
  expect(authorFrom(value)).toBeUndefined();
});

const upload = "0123456789abcdef0123456789abcdef";

test("a picture and a file have addresses of their own", () => {
  expect(imagePath(upload)).toBe(`/images/${upload}`);
  expect(filePath(upload)).toBe(`/files/${upload}`);
  expect(filePath(upload, "")).toBe(`/files/${upload}`);
  expect(filePath(upload, "Lembar kerja")).toBe(`/files/${upload}?name=Lembar%20kerja`);
  expect(filePath(upload, "a&b=c#d?e/f")).toBe(`/files/${upload}?name=a%26b%3Dc%23d%3Fe%2Ff`);
});

test.each(["Lembar kerja 1.pdf", "a&name=other", "50% #1?", "c++", "a+b", "'\"\\", "../../etc/passwd", "الواجب الأول", "宿題 🎉", "é", "a\r\nb", " ", "%20", "%00", "x".repeat(120)])("a download named %j reads back the same, and the file's id stays the path", (name) => {
  const url = new URL(filePath(upload, name), "http://x");
  expect(url.searchParams.get("name")).toBe(name);
  expect(url.searchParams.getAll("name")).toHaveLength(1);
  expect([...url.searchParams.keys()]).toEqual(["name"]);
  expect([url.pathname, url.hash]).toEqual([`/files/${upload}`, ""]);
  expect(filePath(upload, name)).toMatch(/^[\x21-\x7e]+$/);
});
