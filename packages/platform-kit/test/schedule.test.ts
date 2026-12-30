import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { dateSaid, weekdays } from "../src/lib/dates";
import * as schedule from "../src/lib/schedule";
import { ScheduleEditor, type Schedule } from "../src/parts/schedule-editor";

/** "09:00-11:00 19:00-21:00" */
const hours = (text: string): schedule.TimeRange[] => text.split(" ").filter(Boolean).map((part, at) => ({ key: String(at), from: part.slice(0, 5), to: part.slice(6) }));
const show = (range: schedule.TimeRange | undefined) => range && `${range.from}-${range.to}`;

describe("the times offered", () => {
  test("a start is any quarter of the day, and an end is later, up to midnight", () => {
    const [range] = hours("19:00-21:00");
    expect(schedule.starts(range!)).toHaveLength(96);
    expect(schedule.starts(range!).at(-1)).toBe("23:45");
    expect(schedule.ends(range!)[0]).toBe("19:15");
    expect(schedule.ends(range!).at(-1)).toBe("24:00");
  });

  test("a time between two quarters stays in the list, in its place", () => {
    const [range] = hours("19:10-19:20");
    expect(schedule.starts(range!).slice(76, 79)).toEqual(["19:00", "19:10", "19:15"]);
    expect(schedule.ends(range!).slice(0, 3)).toEqual(["19:15", "19:20", "19:30"]);
  });

  test("another start keeps the length, as far as the day goes", () => {
    const [range] = hours("19:00-21:00");
    expect(show(schedule.startAt(range!, "08:15"))).toBe("08:15-10:15");
    expect(show(schedule.startAt(range!, "23:00"))).toBe("23:00-24:00");
  });
});

test.each([
  ["", "19:00-21:00"],
  ["09:00-11:00", "12:00-13:00"],
  // In any order, and with hours inside others.
  ["15:00-16:00 09:00-14:30", "17:00-18:00"],
  ["09:00-14:30 10:00-11:00", "15:30-16:30"],
  ["09:00-22:30", "22:30-23:30"],
  ["09:00-23:30", "07:00-08:00"],
  ["01:00-24:00", "00:00-01:00"],
  ["00:00-08:00 08:30-24:00", "08:00-08:30"],
  ["00:00-24:00", undefined],
])("a day with %s goes on with %s", (day, expected) => {
  const next = schedule.nextRange(hours(day), "new");
  expect(show(next)).toBe(expected);
  if (next) expect(schedule.rangeProblem([...hours(day), next], next, 15)).toBeUndefined();
});

test("an empty day starts with the hours of another", () => {
  expect(schedule.nextRange([], "new", { key: "old", from: "07:00", to: "08:30" })).toEqual({ key: "new", from: "07:00", to: "08:30" });
});

test("hours that overlap or are too short say so, and hours that touch don't", () => {
  const day = hours("09:00-11:00 11:00-11:45 10:30-11:15 19:00-19:30");
  expect(day.map((range) => schedule.rangeProblem(day, range, 45))).toEqual([undefined, undefined, "This overlaps 09:00 to 11:00.", "Too short for a session of 45 minutes."]);
});

test("a date is said with its weekday, whatever the server's time zone", () => {
  expect(dateSaid("2027-01-14")).toBe("Thursday, 14 January 2027");
  expect(dateSaid("2028-02-29")).toBe("Tuesday, 29 February 2028");
  expect(dateSaid("2027-01-03")).toBe("Sunday, 3 January 2027");
});

test("a day is added once, not in the past, and in its place", () => {
  const days = [{ key: "a", date: "2027-01-14", ranges: [] }, { key: "b", date: "2027-03-01", ranges: [] }];
  const problem = (date: string) => schedule.dateProblem(days, date, "2027-01-04");
  expect([problem(""), problem("2027-01-03"), problem("2027-01-14"), problem("2027-01-04")]).toEqual(["Pick a day first.", "That day is over.", "That day is already in the list.", undefined]);
  expect(schedule.addDay(days, "2027-02-01", "c").map((day) => day.key)).toEqual(["a", "c", "b"]);
  expect(days).toHaveLength(2);
});

describe("ScheduleEditor", () => {
  const start: Schedule = { timeZone: "Asia/Jakarta", minutes: 30, week: [hours("19:00-21:00"), [], [], [], [], [], []], days: [{ key: "x", date: "2027-01-14", ranges: [] }] };
  const draw = (props: { maxRanges?: number; maxDays?: number } = {}) =>
    html(h(ScheduleEditor, { value: start, onChange: () => undefined, timeZones: [{ value: "Asia/Jakarta", label: "Jakarta (UTC+7)" }], lengths: [30, 45, 60], today: "2027-01-04", maxRanges: 28, maxDays: 100, newKey: () => "n", ...props }));
  const off = (markup: string) => markup.match(/<button[^>]* disabled=""/g)?.length ?? 0;

  test("shows every day by its name, and what each time is", () => {
    const markup = draw();
    for (const name of [...weekdays, "Thursday, 14 January 2027"]) expect(markup).toContain(`>${name}</h3>`);
    expect(markup).toContain('aria-label="Monday, 19:00 to 21:00"');
    expect(markup).toContain('aria-label="Delete Monday, 19:00 to 21:00"');
    expect(markup.match(/>Not available</g)).toHaveLength(7);
    expect(off(markup)).toBe(0);
  });

  test("at a limit nothing more can be added, and it says why", () => {
    expect(off(draw({ maxRanges: 1 }))).toBe(7);
    expect(draw({ maxRanges: 1 })).toContain("A week can hold at most 1 time.");
    expect(off(draw({ maxDays: 1 }))).toBe(1);
    expect(draw({ maxDays: 1 })).toContain("At most 1 day can differ.");
  });
});
