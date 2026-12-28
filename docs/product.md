# Product

Patria Learn is a free course site for the Patria Developer community. A member writes a course, publishes it, and anyone can read it.

"Patria Learn" is the name for now. The site reads it from one place, `packages/web/src/site.ts`.

## Who it's for

| Person | What they do | Account |
|---|---|---|
| Reader | Opens a course and reads it | None |
| Author | Writes and publishes courses | Signs in with Google |
| Admin | Unpublishes courses and edits the topic list | Named in the server settings |

Members come from many fields: programming, design, English and more. Nothing on the site may assume the reader or the author is a programmer.

## What's in v1

- A catalog of published courses, to filter by topic and level, sort and search.
- A course page, and lessons read one after the other.
- Sign-in with Google, needed only for writing.
- An editor with a `/` menu: heading, code, image, YouTube video, callout, a reference that leads to another site, and a file for readers to download (PDF, Word, text, Markdown, CSV).
- Chapters and lessons that can be added, renamed, deleted and dragged.
- Drafts that save by themselves, then publish and unpublish.
- An admin page: the newest courses, and the topic list.

The features and their order are in [progress.md](progress.md).

## What we won't build in v1

Progress tracking, comments, certificates, badges, quizzes, leaderboards, video hosting, a mobile app, co-authors.

We add one of these when two people ask for it.

## Rules of the product

1. Any signed-in member can publish. There is no approval step for now.
2. Only the author can edit a course. An admin can only take it off the catalog. Then its author can publish it again only after an admin allows it.
3. Drafts save by themselves. Changes to a published course go live only when the author presses "Save changes".
4. Only an author's name and picture are public. The email address is stored for sign-in and never shown.
5. The interface is in English. Authors can write in any language.
6. There are limits, so one member can't fill the server. All numbers are in `packages/web/src/limits.ts`, and the forms and the server both read them: 50 courses per member, 30 chapters and 100 lessons per course, 10 MB per picture, 20 MB per file, and 100 MB of pictures and files per member.

## One name for each thing

Use these words on screen, in code and in docs. Don't use the ones on the right.

| Say | Meaning | Don't say |
|---|---|---|
| Course | What an author writes: a title, a description, a level, a topic, a cover and chapters | Class, module |
| Chapter | A named group of lessons inside a course | Section, unit |
| Lesson | One page of a course | Article, post, material |
| Reference | A card in a lesson that leads to a page on another site | Resource, bookmark, embed |
| Topic | What a course is about. An admin edits the list | Track, category, tag |
| Level | Beginner, Intermediate or Advanced | Difficulty |
| Catalog | The list of published courses, and the home page | Library, course list |
| Draft | A course that was never published. Only its author sees it | Unlisted |
| Published | On the catalog. Anyone can read it | Live, public |
| Unpublished | Taken off the catalog by its author or an admin | Archived, hidden |
| Author | The member who wrote the course | Teacher, instructor, mentor |
| Reader | Anyone who reads | Student, user |
| Member | Anyone who has signed in | User |
| Kit | `packages/platform-kit`, the folder that holds the whole look | Design system, UI library |
