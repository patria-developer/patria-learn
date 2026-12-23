# P3. My courses

- **New:** `/my-courses` lists a member's courses, the last changed first, each with its state: Draft, Published, Unpublished or "Taken off by an admin". A published one has a link to what readers see.
- **New:** at 50 courses the button "Write a course" is off, and the page says why.
- **For builders:** `ItemList` in the kit is a list of things with a name, badges, a line of facts, links and buttons.
- **For builders:** `ago(date)` in `packages/web/src/ago.ts` says how long ago something was. It reads the same in every time zone. Use it in server components only, so the browser never works it out again.
- **For builders:** `packages/web/sample-data.sql` has members who can sign in with the practice server. Rina has a course in every state.
