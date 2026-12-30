/** How a date is said. Written out here, because a server and a browser can put the comma of a language differently. */

export const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Year, month (1 to 12) and day of a date such as "2027-01-14". */
const partsOf = (date: string) => date.split("-").map(Number) as [number, number, number];

/** 0 for Monday to 6 for Sunday. */
export function weekdayOf(date: string) {
  const [year, month, day] = partsOf(date);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

/** "Thursday, 14 January 2027" */
export function dateSaid(date: string) {
  const [year, month, day] = partsOf(date);
  return `${weekdays[weekdayOf(date)]}, ${day} ${months[month - 1]} ${year}`;
}
