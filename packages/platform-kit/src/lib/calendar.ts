/** Months for a calendar, as text such as "2027-01". No React, so it can be tested without a browser. */
import { months } from "#lib/dates";

export const monthOf = (date: string) => date.slice(0, 7);

/** "January 2027" */
export const monthSaid = (month: string) => `${months[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

/** Every date of a month. */
export function datesOf(month: string) {
  const [year, number] = month.split("-").map(Number);
  // Day 0 of the next month is the last one of this month.
  const last = new Date(Date.UTC(year!, number!, 0)).getUTCDate();
  return Array.from({ length: last }, (_, at) => `${month}-${String(at + 1).padStart(2, "0")}`);
}

/** From the month of one date to that of another, also the ones between them. */
export function monthsBetween(first: string, last: string) {
  const list = [];
  let [year, number] = first.split("-").map(Number) as [number, number];
  for (let month = monthOf(first); month <= monthOf(last); month = `${year}-${String(number).padStart(2, "0")}`) {
    list.push(month);
    [year, number] = number === 12 ? [year + 1, 1] : [year, number + 1];
  }
  return list;
}
