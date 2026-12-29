import { expect, test } from "vitest";
import { limits } from "../../../limits";
import { missing, split, typed, type Fields } from "./words";

const whole: Fields = { headline: "Developer", bio: "I teach", languages: ["Indonesian", " English"], topics: [], timeZone: "Asia/Jakarta", sessionMinutes: 30, meetingUrl: "", bookingNote: "", open: false };

test("each field that has to say something is named, in the order of the page", () => {
  expect(missing(whole)).toEqual({});
  expect(Object.keys(missing({ ...whole, headline: " ", bio: "\n", languages: ["", " "], timeZone: "" }))).toEqual(["headline", "bio", "languages", "timeZone"]);
});

test("languages are counted once each, and a missing comma is noticed", () => {
  const many = (amount: number) => Array.from({ length: amount }, (_, at) => `Language ${at}`);
  expect(missing({ ...whole, languages: [...many(limits.languages), " LANGUAGE 1", ""] })).toEqual({});
  expect(missing({ ...whole, languages: many(limits.languages + 1) }).languages).toContain(`at most ${limits.languages}`);
  expect(missing({ ...whole, languages: ["a".repeat(limits.language + 1)] }).languages).toContain("Put a comma");
});

test("a link is only asked for when something is typed", () => {
  expect(missing({ ...whole, meetingUrl: "meet.example.org/me" })).toEqual({});
  expect(missing({ ...whole, meetingUrl: "my room" }).meetingUrl).toContain("isn't a link");
  expect(missing({ ...whole, meetingUrl: `example.org/${"a".repeat(limits.link)}` }).meetingUrl).toContain("too long");
});

test("what is typed between commas comes back letter by letter", () => {
  for (const text of ["", "Indo", "Indonesian,", "Indonesian, ", "Indonesian, English"]) expect(typed(split(text))).toBe(text);
});
