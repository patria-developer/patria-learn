/** What readers will learn from a course: a line each in the author's form, an item each in the database and on the page. */
import { limits } from "./limits";
import { cleanLine } from "./text";

/** What a pasted list starts its lines with: "- ", "• " or "1. ". The course page has a sign of its own. */
const listSign = /^(?:(?:[-*•–]|\d{1,2}[.)])\s+)+/;

/** The lines as they are stored: tidied, without the empty ones. */
export const outcomesFrom = (lines: string[]) => lines.map((line) => cleanLine(line).replace(listSign, "")).filter(Boolean);

/** Why these lines can't be saved, for their author, or undefined when they can. */
export function outcomesProblem(lines: string[]) {
  const all = outcomesFrom(lines);
  if (all.length > limits.outcomes) return `These are ${all.length} lines, and ${limits.outcomes} fit. Take out ${all.length - limits.outcomes}.`;
  const long = all.find((line) => line.length > limits.outcome);
  if (!long) return undefined;
  const over = long.length - limits.outcome;
  return `The line that starts with “${cleanLine(long.slice(0, 30))}” is ${over} ${over === 1 ? "letter" : "letters"} too long.`;
}
