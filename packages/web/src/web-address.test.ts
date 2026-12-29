import { expect, test } from "vitest";
import { shownAddress, webAddress } from "./web-address";

test.each([
  ["https://github.com/rina", "https://github.com/rina"],
  ["http://example.org", "http://example.org/"],
  ["  github.com/rina  ", "https://github.com/rina"],
  ["HTTPS://Example.org/A", "https://example.org/A"],
  ["www.example.org/a b?q=1#x", "https://www.example.org/a%20b?q=1#x"],
  // Where it leads is what it says.
  ["//example.org\\@evil.example", "https://example.org/@evil.example"],
  ["bücher.example/über", "https://xn--bcher-kva.example/%C3%BCber"],
])("%j is %j", (typed, address) => {
  expect(webAddress(typed)).toBe(address);
  expect(webAddress(address)).toBe(address);
});

test.each([
  "",
  "my portfolio",
  "github",
  "localhost:3000",
  "https://",
  "https://localhost",
  "javascript:alert(1)",
  "javascript://example.org/%0aalert(1)",
  "java\nscript:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "mailto:rina@example.org",
  "rina@example.org",
  "ftp://example.org/a",
  "file:///etc/passwd",
  "https://github.com@evil.example/",
  "https://rina:secret@example.org/",
])("%j isn't an address on the web", (typed) => {
  expect(webAddress(typed)).toBeUndefined();
});

test("an address is shown without what everyone knows", () => {
  expect(["https://www.example.org/", "http://github.com/rina/", "https://example.org/a?b=https://c.example/"].map(shownAddress)).toEqual(["example.org", "github.com/rina", "example.org/a?b=https://c.example"]);
});
