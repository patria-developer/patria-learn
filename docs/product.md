# Product

Patria Learn is where Patria Developer members learn from mentors. Mentors write the courses, and anyone can read them for free. What is built so far is in [progress.md](progress.md), and what a member may do today in [architecture.md](architecture.md).

"Patria Learn" is the name for now. The site reads it from one place, `packages/web/src/site.ts`.

## Where it's going

1. **Roles** (M8): every member is a student or a mentor.
2. **Learning** (M10): students save courses, track finished lessons and keep notes.
3. **Mentorship** (M9): students book a session with a mentor.

Each step goes online when all of it works.

## Who it's for

| Person | What they do | Account |
|---|---|---|
| Visitor | Reads every published course, and looks at mentors and their free times | None |
| Student | What a visitor does, and books sessions with a mentor | Signs in with Google. Every member starts as a student |
| Mentor | What a student does, and writes and publishes courses, and opens for sessions | A member whom an admin made a mentor |
| Admin | Says who is a mentor, takes courses off the catalog, suspends a mentor's page and edits the topic list | A member named in the server settings. Not a mentor by that alone |

Reading never needs an account, whatever else is added. Booking a session does, because a mentor has to know who comes. [Decision 18](decisions/018-roles-student-mentor-admin.md) says how the roles work.

**Who can be a mentor:** someone an admin knows from the community, who can show something they made or taught.

Until A2 in [progress.md](progress.md) is built there are no roles: every member can write.

Members come from many fields: programming, design, English and more. Nothing on the site may assume the reader or the author is a programmer.

## What's in v1

- A catalog of published courses, to filter by topic and level, sort and search.
- A course page that says what readers will learn and need first, when its author filled that in, and lessons read one after the other.
- Sign-in with Google, needed only for writing.
- An editor with a `/` menu: heading, code, image, YouTube video, callout, and a file for readers to download (PDF, Word, text, Markdown, CSV).
- Chapters and lessons that can be added, renamed, deleted and dragged.
- Drafts that save by themselves, then publish and unpublish.
- An admin page: the newest courses, and the topic list.

The features and their order are in [progress.md](progress.md).

## What's in v2

- Roles: student, mentor and admin, and a way to ask to become a mentor.
- A page for each mentor, and a list of mentors to filter by topic.
- Sessions of one mentor and one student: the mentor's availability, booking a slot, confirming, cancelling, a file for the calendar, and mail when the server has a mail server.
- On a course's page: what a reader will learn.
- For students: saved courses, the lessons they finished, and notes and bookmarks that only they can see.

The features are M8 to M10 in [progress.md](progress.md), in the order of [the three steps](#where-its-going). [Decision 19](decisions/019-mentorship-booking.md) says how booking works.

## What we won't build

Comments, certificates, badges, quizzes, leaderboards, video hosting, a mobile app, co-authors.

`CONTRIBUTING.md` says how to propose one of these.

## Rules of the product

1. Only a mentor can write and publish. An admin says who is a mentor, and no course waits for an approval. Until A2 is built, any signed-in member can.
2. Only the author can edit a course. An admin can only take it off the catalog. Then its author can publish it again only after an admin allows it.
3. Drafts save by themselves. Changes to a published course go live only when the author presses "Save changes".
4. Of an author, only the name is public, and of a mentor also what they write on their page. The email address is stored for sign-in and never shown, also not to the other person in a session.
5. The interface is in English. Authors can write in any language.
6. There are limits, so one member can't fill the server. All numbers are in `packages/web/src/limits.ts`, and the forms and the server both read them: 50 courses per member, 30 chapters and 100 lessons per course, 10 MB per picture, 20 MB per file, and 100 MB of pictures and files per member.
7. A session is between two people. Only they see what it is about, its link and its notes.

## One name for each thing

Use these words on screen, in code and in docs. Don't use the ones on the right.

| Say | Meaning | Don't say |
|---|---|---|
| Course | What an author writes: a title, a description, a level, a topic, a cover and chapters | Class, module |
| Chapter | A named group of lessons inside a course | Section, unit |
| Lesson | One page of a course | Article, post, material |
| Topic | What a course is about. An admin edits the list | Track, category, tag |
| Level | Beginner, Intermediate or Advanced | Difficulty |
| Outcome | One thing readers will learn from a course. On its page they stand under "What you'll learn" | Goal, objective |
| Catalog | The list of published courses, and the home page | Library, course list |
| Draft | A course that was never published. Only its author sees it | Unlisted |
| Published | On the catalog. Anyone can read it | Live, public |
| Unpublished | Taken off the catalog by its author or an admin | Archived, hidden |
| Author | The mentor who wrote a certain course | Teacher, instructor, creator |
| Visitor | Anyone who hasn't signed in | Guest, anonymous user |
| Reader | Anyone who reads a course, with an account or without | User |
| Member | Anyone who has signed in. Every member is a student or a mentor | User |
| Student | A member who isn't a mentor. About a session: the member who booked it, whatever their role | Learner, mentee |
| Mentor | A member who may write courses and open for sessions | Teacher, instructor, coach |
| Admin | A member who looks after the site | Moderator, owner |
| Mentorship | Everything around sessions: mentors' pages, availability and booking | Coaching, consulting |
| Session | One talk between a mentor and a student, at a set time. In the code `sessions` are sign-ins, so there a session is a booking | Meeting, call, appointment |
| Booking | A student's request for a session, and what becomes of it: pending, confirmed, declined, cancelled or completed. "Not answered" when its time came before an answer | Reservation, order |
| Purpose | What a student wants to talk about in a session | Agenda, topic |
| Availability | The hours a mentor gives each week, and the days that differ | Schedule, calendar |
| Slot | One free time that can be booked | Appointment, opening |
| Bookmark | A mark that a member puts on a lesson, to find it again. Only they see it | Marked lesson, favorite |
| Kit | `packages/platform-kit`, the folder that holds the whole look | Design system, UI library |
