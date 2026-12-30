import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { datesOf, monthSaid, monthsBetween } from "../src/lib/calendar";
import { dateSaid, weekdayOf } from "../src/lib/dates";
import { SlotPicker, type SlotDay } from "../src/parts/slot-picker";

test("a date is said with its weekday, whatever the server's time zone", () => {
  expect(dateSaid("2027-01-14")).toBe("Thursday, 14 January 2027");
  expect(["2027-01-04", "2027-01-10", "2028-02-29"].map(weekdayOf)).toEqual([0, 6, 1]);
});

test("a month has its own number of days", () => {
  expect(["2027-01", "2027-02", "2028-02", "2027-04", "2027-12"].map((month) => datesOf(month).length)).toEqual([31, 28, 29, 30, 31]);
  expect([datesOf("2027-12")[0], datesOf("2027-12").at(-1)]).toEqual(["2027-12-01", "2027-12-31"]);
  expect(monthSaid("2027-12")).toBe("December 2027");
});

test("the months from one date to another hold those between, over a new year too", () => {
  expect(monthsBetween("2027-11-30", "2028-02-01")).toEqual(["2027-11", "2027-12", "2028-01", "2028-02"]);
  expect(monthsBetween("2027-01-14", "2027-01-31")).toEqual(["2027-01"]);
});

describe("SlotPicker", () => {
  const days: SlotDay[] = [
    { date: "2027-01-14", slots: [{ value: "a", from: "19:00", to: "19:30" }, { value: "b", from: "19:45", to: "20:15" }] },
    { date: "2027-02-02", slots: [{ value: "c", from: "08:00", to: "08:30" }] },
  ];
  const draw = (value: string | null, free = days) => html(h(SlotPicker, { days: free, zone: "Jakarta (UTC+7)", value, onValueChange: () => undefined, none: h("a", { href: "/mentors" }, "See other mentors") }));
  const radios = (markup: string) => [...markup.matchAll(/<span\b[^>]*role="radio"[^>]*>/g)].map(([tag]) => `${/aria-checked="(\w+)"/.exec(tag)![1] === "true" ? "* " : ""}${/aria-label="([^"]*)"/.exec(tag)![1]}`);

  test("opens the first day with a free time, picks no time, and always names the time zone", () => {
    const markup = draw(null);
    expect(radios(markup)).toEqual(["* Thursday, 14 January 2027, 2 free times", "19:00 to 19:30", "19:45 to 20:15"]);
    expect(markup).toContain('All times are in <span class="font-semibold">Jakarta (UTC+7)</span>.');
    expect(markup).toContain('<p role="status">Pick a time.</p>');
  });

  test("opens the day and the month of the picked time, and says it in full", () => {
    const markup = draw("c");
    expect(radios(markup)).toEqual(["* Tuesday, 2 February 2027, 1 free time", "* 08:00 to 08:30"]);
    expect(markup.replace(/<[^>]*>/g, "")).toContain("You picked Tuesday, 2 February 2027, 08:00 to 08:30.");
  });

  test("a picked time that is gone isn't said to be picked", () => {
    expect(draw("c", days.slice(0, 1))).toContain("Pick a time.");
  });

  test("the first of a month stands under its weekday", () => {
    // 1 January 2027 is a Friday.
    expect(draw(null)).toMatch(/grid-column-start:5"[^>]*><span aria-hidden="true"[^>]*>1</);
  });

  test("without any free time it says so, and what to do instead", () => {
    const markup = draw(null, []);
    expect(markup).toContain("No free times");
    expect(markup).toContain("See other mentors");
    expect(radios(markup)).toEqual([]);
  });
});
