# N17. What readers will learn

- **New:** a course can say what readers will learn, up to 10 lines, and what they need first. The author writes both on the course's own page, a line for each thing, and a list can be pasted in whole. Readers see them above the lessons. Both are optional, and a course without them looks as before.
- **Database:** adds `courses.outcomes` and `courses.prerequisites`, both empty for every course there is. Nothing is removed.
- **For builders:** `outcomesFrom` in `packages/web/src/outcomes.ts` tidies the lines, and `outcomesProblem` says what doesn't fit. A save that leaves the two out keeps what the course has, so a page that was open during a release loses nothing. The kit's `CourseBrief` shows them.
