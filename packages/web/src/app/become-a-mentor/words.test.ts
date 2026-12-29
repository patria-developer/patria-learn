import { expect, test } from "vitest";
import { limits } from "../../limits";
import { applyNo, empty, missing, type Why } from "./words";

const whole = { headline: "Developer", bio: "I teach", expertise: "SQL", portfolioUrl: "" };

test("each field that says nothing is named, and a link is only asked for when there is one", () => {
  expect(missing(whole)).toEqual({});
  expect(missing({ ...whole, portfolioUrl: "example.org" })).toEqual({});
  expect(Object.keys(missing(empty))).toEqual(["headline", "bio", "expertise"]);
  expect(Object.keys(missing({ headline: " ", bio: "\n\u200b", expertise: "\t", portfolioUrl: " " }))).toEqual(["headline", "bio", "expertise"]);
  expect(missing({ ...whole, portfolioUrl: "my portfolio" }).portfolioUrl).toContain("isn't a link");
  expect(missing({ ...whole, portfolioUrl: `example.org/${"a".repeat(limits.link)}` }).portfolioUrl).toContain("too long");
});

test("every no says that nothing was sent, or that sending again is safe", () => {
  const all: Why[] = ["signed-out", "not-allowed", "pending", "invalid", "other-site", "blocked", "failed", "too-long"];
  for (const why of all) expect(applyNo(why), why).toMatch(/^Not sent\./);
  expect(applyNo("offline")).toContain("never sent twice");
  expect(new Set(all.map(applyNo)).size).toBe(all.length - 1);
});
