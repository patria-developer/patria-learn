import { expect, test } from "vitest";
import { clean, cleanLine, cleanText } from "./text";

test.each<[string, string]>([
  ["plain words", "plain words"],
  ["  spaces  around  ", "spaces around"],
  ["a\nb\r\nc\td", "a b c d"],
  ["a\u0007b\u001bc\u007fd\u0085e", "a b c d e"],
  ["a\u00a0b\u3000c\u2028d\ufeffe", "a b c d e"],
  ["a\0b", "ab"],
  ["a \0 b", "a b"],
  ["half \ud83d emoji \ude00", "half emoji"],
  ["whole 😀 emoji", "whole 😀 emoji"],
  ["cafe\u0301", "caf\u00e9"],
  ["שלום مرحبا \u202eabc", "שלום مرحبا \u202eabc"],
  ["<script>alert(1)</script>", "<script>alert(1)</script>"],
  ["", ""],
  // Nothing to see: zero-width space, word joiner, soft hyphen, Hangul filler, empty Braille.
  ["\u200b", ""],
  [" \u2060\u00ad ", ""],
  ["\u3164\u2800", ""],
  // Something to see, and what joins it stays.
  ["\u200ba", "\u200ba"],
  ["👩\u200d💻", "👩\u200d💻"],
  ["می\u200cروم", "می\u200cروم"],
  ["\0\ud800\n \t", ""],
])("the line %j becomes %j", (given, line) => {
  expect(cleanLine(given)).toBe(line);
});

test.each<[string, string]>([
  ["  two\n\tlines  ", "  two\n\tlines  "],
  ["a\0\0b", "ab"],
  ["\ud800a\udfff", "a"],
  ["\ude00\ud83d", ""],
  ["😀𝄞", "😀𝄞"],
  ["e\u0301", "\u00e9"],
])("clean keeps the lines and drops what Postgres refuses: %j", (given, kept) => {
  expect(clean(given)).toBe(kept);
});

test.each<[string, string]>([
  ["one line", "one line"],
  ["  one  \n\ttwo  ", "one\ntwo"],
  ["one\r\ntwo\rthree", "one\ntwo\nthree"],
  ["one\n\n\n \n\ntwo", "one\n\ntwo"],
  ["\n\n one \n\n", "one"],
  ["a\0b\n\ud800c", "ab\nc"],
  [" \n\u200b\n ", ""],
  ["", ""],
])("the text %j becomes %j", (given, text) => {
  expect(cleanText(given)).toBe(text);
  expect(cleanText(text)).toBe(text);
});

test("what comes out is always well formed", () => {
  for (const sign of ["\ud800", "\udbff", "\udc00", "\udfff"]) {
    for (const given of [sign, `a${sign}`, `${sign}a`, sign.repeat(3), `${sign}\0${sign}`]) expect(cleanLine(given).isWellFormed(), JSON.stringify(given)).toBe(true);
  }
});
