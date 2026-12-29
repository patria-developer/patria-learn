# B2. A mentor's page

- **New:** a mentor makes a page about themselves at `/my-mentorship/profile`, from the account menu: who they are, topics, languages, time zone, and whether they take new sessions. Nobody sees it before they save it once.
- **New:** everyone reads it at `/mentors/<id>`, with the mentor's courses. The author's name on a course page leads there when there is one.
- **New:** `/privacy` tells about it. `ops forget-member` says whether a member has such a page, and deletes it.
- **Database:** adds the tables `mentor_profiles` and `mentor_topics`. Nothing is removed.
- **To know:** a page can say "Open for sessions" before sessions can be booked. That comes with B3 and B4.
- **For builders:** the kit has `CheckGroup`. `src/time-zone.ts` names time zones, and `server/mentors.ts` is the one place that reads and saves a mentor's page. After `bun run sample` Rina, Sekar and Bayu have a page.
