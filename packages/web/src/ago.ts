/**
 * How long ago something happened, in English: "3 hours ago". It reads the same in every time zone, which a date
 * doesn't. Pages work it out on the server only, so there is nothing for the browser to disagree with.
 */
const units = [
  ["year", 365.25 * 86_400],
  ["month", 30.44 * 86_400],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
] as const;
const words = new Intl.RelativeTimeFormat("en", { numeric: "always" });

/** Rounded down, so it never says more time passed than did. A time a little ahead of this clock is "just now". */
export function ago(then: Date, now = new Date()): string {
  const seconds = (now.getTime() - then.getTime()) / 1000;
  for (const [unit, size] of units) {
    if (seconds >= size) return words.format(-Math.floor(seconds / size), unit);
  }
  return "just now";
}
