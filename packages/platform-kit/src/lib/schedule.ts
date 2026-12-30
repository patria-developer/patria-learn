/**
 * A mentor's hours: adding, moving and checking them.
 * No React, so it can be tested without a browser. Nothing here changes the list it is given.
 *
 * A time of day is text such as "19:00". A range ends at "24:00" when it lasts until midnight.
 */

export type TimeRange = { key: string; from: string; to: string };
/** A date, such as "2027-01-14", with hours of its own. Without any it is a day off. */
export type DifferentDay = { key: string; date: string; ranges: TimeRange[] };
export type Schedule = {
  /** Such as "Asia/Jakarta". All times are meant in it. */
  timeZone: string;
  /** How long a session is. */
  minutes: number;
  /** Seven lists, Monday first. */
  week: TimeRange[][];
  /** In the order of their dates. */
  days: DifferentDay[];
};

const DAY = 24 * 60;
/** Times are offered in quarters of an hour. */
const STEP = 15;

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const timeOf = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** The times from one to another, in steps, and the current one also when it lies between two steps. */
function times(first: number, last: number, current: string) {
  const list = [];
  for (let at = first; at <= last; at += STEP) list.push(timeOf(at));
  return list.includes(current) ? list : [...list, current].sort();
}

/** When a range can start. */
export const starts = (range: TimeRange) => times(0, DAY - STEP, range.from);
/** When it can end: always after its start, so it is never the wrong way round. */
export const ends = (range: TimeRange) => times((Math.floor(minutesOf(range.from) / STEP) + 1) * STEP, DAY, range.to);

/** A range that starts at another time stays as long as it was, as far as the day goes. */
export function startAt(range: TimeRange, from: string): TimeRange {
  const length = minutesOf(range.to) - minutesOf(range.from);
  return { ...range, from, to: timeOf(Math.min(minutesOf(from) + length, DAY)) };
}

const inOrder = (ranges: TimeRange[]) => [...ranges].sort((a, b) => minutesOf(a.from) - minutesOf(b.from));

/**
 * The next hours for a day, or nothing when the day is full. An empty day gets those of `like`, because most people have
 * time at the same hours on several days. A day that has some gets an hour, after a pause of an hour where there is room.
 */
export function nextRange(ranges: TimeRange[], key: string, like?: TimeRange): TimeRange | undefined {
  if (!ranges.length) return { from: "19:00", to: "21:00", ...like, key };
  let free = 0;
  const gaps: [number, number][] = [];
  for (const range of inOrder(ranges)) {
    gaps.push([free, minutesOf(range.from)]);
    free = Math.max(free, minutesOf(range.to));
  }
  gaps.push([free, DAY]);
  const long = (gap: [number, number]) => gap[1] - gap[0];
  // After the last one if there is an hour left there, and else where most of the day is free.
  const gap = long(gaps.at(-1)!) >= 60 ? gaps.at(-1)! : gaps.reduce((most, one) => (long(one) > long(most) ? one : most));
  if (long(gap) < STEP) return undefined;
  const pause = long(gap) >= 120 ? 60 : 0;
  // Beside the hours the day has: after the last ones, or before the ones that end the gap.
  const from = gap === gaps.at(-1) ? gap[0] + pause : Math.max(gap[1] - pause - 60, gap[0]);
  return { key, from: timeOf(from), to: timeOf(Math.min(from + 60, gap[1])) };
}

/** What is wrong with a range, in words. Two that only touch are fine. */
export function rangeProblem(ranges: TimeRange[], range: TimeRange, minutes: number): string | undefined {
  const [from, to] = [minutesOf(range.from), minutesOf(range.to)];
  // Said once, at the lower of the two.
  const before = ranges.slice(0, ranges.findIndex((one) => one.key === range.key));
  const over = before.find((one) => minutesOf(one.from) < to && from < minutesOf(one.to));
  if (over) return `This overlaps ${over.from} to ${over.to}.`;
  if (to - from < minutes) return `Too short for a session of ${minutes} minutes.`;
  return undefined;
}

/** Why a date can't become a day that differs. An unfinished date is empty. */
export function dateProblem(days: DifferentDay[], date: string, today: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Pick a day first.";
  if (date < today) return "That day is over.";
  if (days.some((day) => day.date === date)) return "That day is already in the list.";
  return undefined;
}

/** In the order of the dates, and a day off until it gets hours. */
export const addDay = (days: DifferentDay[], date: string, key: string): DifferentDay[] => [...days, { key, date, ranges: [] }].sort((a, b) => (a.date < b.date ? -1 : 1));
