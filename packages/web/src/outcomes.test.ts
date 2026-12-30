import { expect, test } from "vitest";
import { limits } from "./limits";
import { outcomesFrom, outcomesProblem } from "./outcomes";

test("a line each, tidied, without empty ones", () => {
  expect(outcomesFrom(["  Make a\tcommit ", "", " \u200b ", "Undo\0 it"])).toEqual(["Make a commit", "Undo it"]);
  expect(outcomesFrom([])).toEqual([]);
});

test("the signs of a pasted list are left out, and nothing else is", () => {
  expect(outcomesFrom(["- one", "* two", "• three", "– four", "1. five", "12) six", "  - 1. seven"])).toEqual(["one", "two", "three", "four", "five", "six", "seven"]);
  const kept = ["-1 is a number", "3D shapes", "2026. A year", "C# - the basics", "1.5 hours of work", "#1 mistake"];
  expect(outcomesFrom(kept)).toEqual(kept);
});

test("tidying what was tidied changes nothing", () => {
  const once = outcomesFrom(["- - a", "1. - 2) b", "-", "- ", "•c"]);
  expect(outcomesFrom(once)).toEqual(once);
});

test("the author is told what doesn't fit, and by how much", () => {
  const lines = (amount: number) => Array.from({ length: amount }, (_, index) => `Line ${index}`);
  expect(outcomesProblem([])).toBeUndefined();
  expect(outcomesProblem([...lines(limits.outcomes), "", " "])).toBeUndefined();
  expect(outcomesProblem(lines(limits.outcomes + 2))).toBe("These are 12 lines, and 10 fit. Take out 2.");
  expect(outcomesProblem([`- ${"x".repeat(limits.outcome)}`])).toBeUndefined();
  expect(outcomesProblem(["fine", `Make a commit ${"x".repeat(110)}`])).toBe("The line that starts with “Make a commit xxxxxxxxxxxxxxxx” is 4 letters too long.");
  expect(outcomesProblem(["y".repeat(limits.outcome + 1)])).toMatch(/ is 1 letter too long\.$/);
});
