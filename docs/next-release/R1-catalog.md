# R1. Catalog

- **New:** a catalog of all published courses, the newest first, 12 a page, with a topic filter and search. Search looks at the title, description, level, author and topic, and every word has to match.
- **New:** a course is at `/courses/12-intro-to-git`. Only the number finds it, so a link keeps working after a rename. [Decision 9](../decisions/009-addresses.md)
- **Database:** adds `courses`, `chapters` and `lessons`. Nothing is removed.
- **For builders:** read courses for a public page only through `packages/web/src/server/courses.ts`. It never returns a draft or an unpublished course.
- **For builders:** make every address with `packages/web/src/address.ts`.
- **For builders:** `useTestDatabase()` from `packages/web/src/server/db/for-tests.ts` gives a quick test a real Postgres with our tables, without Docker.
- **For builders:** `bun run sample` puts "Intro to Git" and 31 made-up courses into an empty database on your PC. The site tests use the same ones. Add a course to `packages/web/sample-data.sql` when you need an odd one.
