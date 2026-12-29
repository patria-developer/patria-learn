# A2. Student and mentor

- **New:** every member is a student or a mentor, and only a mentor writes courses. Whoever has a course already, a draft too, is a mentor. Everyone else, and everyone who signs in from now on, is a student: they read, and the pages for writing say that only mentors can write.
- **New:** someone who isn't a mentor any more keeps the list of what they wrote, with buttons to unpublish and delete.
- **New:** `/privacy` says that the role is kept.
- **Changed:** "My courses" and "Write a course" show only for those who can use them.
- **Database:** adds the column `role` to `members`, `student` unless said otherwise. Nothing is removed.
- **For builders:** `mentorOnly` and `isMentor` in `server/permissions.ts`, and `mentorOrRefused` in `server/member.ts` for a page. In a browser test "Rina" and "Dimas" are mentors and "Wulan" is a student. `signInAsNew` and `giveRole` in `e2e/helpers.ts` make someone else.
- **Only together with A3:** until then there is no page that gives someone the role, so this can't go online alone.
