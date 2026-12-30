# B1. Kit part for picking a time

- **New:** nothing on the site yet. The kit page at `/kit` shows the part with which a student picks a free time: a calendar with the free days, the times of one day, and the time zone they are in.
- **For builders:** `SlotPicker` knows nothing of time zones. The page works out the dates and times for the zone it shows, and hands over that zone in words, such as "Jakarta (UTC+7)". `lib/dates.ts` says a date with its weekday, the same on the server and in the browser.
