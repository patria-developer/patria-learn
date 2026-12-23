import { expect, test } from "vitest";
import { ago } from "./ago";

const now = new Date("2026-12-23T12:00:00Z");
const before = (seconds: number) => ago(new Date(now.getTime() - seconds * 1000), now);

test("how long ago, rounded down", () => {
  const hour = 3600;
  const day = 24 * hour;
  expect([-30, 0, 59, 60, 119, hour - 1, hour, day - 1, day, 30 * day, 31 * day, 365 * day, 366 * day, 800 * day].map(before)).toEqual([
    "just now",
    "just now",
    "just now",
    "1 minute ago",
    "1 minute ago",
    "59 minutes ago",
    "1 hour ago",
    "23 hours ago",
    "1 day ago",
    "30 days ago",
    "1 month ago",
    "11 months ago",
    "1 year ago",
    "2 years ago",
  ]);
});
