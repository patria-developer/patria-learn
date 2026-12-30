# B1. Kit part for a mentor's hours

- **New:** nothing on the site yet. The kit page at `/kit` shows the editor for a mentor's hours: the time zone, how long a session is, the hours of each weekday, and the days that differ.
- **For builders:** `ScheduleEditor` holds nothing itself: give it a `Schedule` and take the changed one from `onChange`. A range ends at "24:00" when it lasts until midnight. Overlapping hours and hours too short for a session are said beside them and still handed over, so the page and the server have to refuse them. `SearchSelect` is new too: a `Select` for a long list, with a box to type in. [design.md](../design.md) says when to use which.
