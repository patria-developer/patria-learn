# Progress

One line per feature, in building order.

- **To do:** an empty box.
- **Doing:** an empty box with a `Next:` line that says the next step.
- **Done:** a ticked box with a `Proof:` line that says what was run and what it showed.

## M0. Foundation

The project runs locally and has its rules written down.

- [x] **F1** Docs
  - Proof: all 23 decisions and 12 principles in the plan were looked up in the docs one by one. The first comparison had missed five of them. They are filled now. The automatic check opens every link between the docs.
- [x] **F2** Progress board
  - Proof: 28 tests on the docs server pass, 12 of them asking for a file it must not show. With that guard removed, 6 fail. A review sent it about 70 more odd requests and got nothing from outside the docs folder. Opened in light, dark and at 390 px wide: nothing too wide, no errors.
- [x] **F3** Platform kit: Classroom colors and components, in light and dark
  - Proof: 167 kit tests pass; with a rule broken on purpose, they fail. The kit page opens in light, dark and on a phone with no accessibility errors, and fits a screen 320 px wide. In high contrast the focus and the chosen option can be seen. The parts were compared by eye with the Classroom moodboard.
- [x] **F4** App skeleton that uses the kit
  - Proof: 43 click-through tests pass on the real site, in light, dark and on a phone. With six fixes in the kit undone, 18 of them fail. The catalog can be read without JavaScript. One test stops the database: the page says it didn't load, and works again after a retry. No accessibility errors.
- [x] **F5** Automatic checks: every change has its note, and all styling comes from the kit
  - Proof: 20 real commits against a released version. All 18 bad ones were refused, such as a class name on a page, a missing note, or a migration dated too early. Both good ones were taken. 11 more tests make real commits, among them a merge, a revert and an amended one.
- [x] **F6** Editor trial: Tiptap against BlockNote
  - Proof: the same lesson in both editors: five kinds of block by keyboard and by touch, paste, undo, 300 blocks, and hostile content. Tiptap's page is half the size. The numbers are in decision 7.
- [x] **F7** Docker setup: app, database and image storage start with one command
  - Proof: one command starts all four services, in 90 seconds the first time and 13 after that. Data is still there after a stop and a start. The database and the image storage can't be reached from nginx.
- [x] **F8** Release command: back up, migrate, check, go back
  - Proof: `bun run test:release` passes: 64 results over 31 cases, among them a failed migration, one dated too early, a crash, a release killed halfway, and going back. With ten guards taken out, all six groups of cases fail. A whole release, with all its tests, takes about 2.5 minutes. While it switches, visitors get an error for about 1 second, measured three times with 20 visits a second. Going back takes 4 seconds.

## M1. Read

Anyone can find a course and read it.

- [x] **R1** Catalog with topic filter and search
  - Proof: 100 quick tests run the course query and the addresses on a real Postgres. Some of them try to get a draft or an unpublished course out, with filters, searches and numbers, and can't. With each of 60 guards taken out, a test fails. On the real site a course is found with a topic, a search and the pages, over 30 courses.
- [x] **R2** Course page
  - Proof: opened in light, dark and on a phone without accessibility errors. A draft, an unpublished course and one that never existed give the same answer: status, headers, page and time were compared.
- [x] **R3** Lesson page with previous and next
  - Proof: the site tests read a course from its first lesson to "Finish course", also without JavaScript. Broken and hostile lessons still show, 50,000 levels deep too. Eight mistakes planted in a copy of the site, such as "Previous" leading to the catalog, each made a test fail.
- [x] **R4** "Intro to Git" as sample content
  - Proof: a reviewer followed all five lessons, command by command, in an empty folder with Git 2.54 on Windows. Every step worked in the order given. Not tried: a Mac, and GitHub itself.
- [x] **R5** Phone layout
  - Proof: measured at 390 px with touch: lesson rows, topics, page numbers and the previous and next buttons are 44 px high, and nothing is wider than the screen at 390 or 320 px. Tried in Chromium with a phone's size, not on a real phone.
- [ ] **R6** First version on the server, at a test address
  - Next: the owner chooses a VPS and a domain, and a GitHub account for the first push.

## M2. Write

A member can write a whole course.

- [ ] **W1** Sign in with Google
- [ ] **W2** Create a course: title, description, level, topic, cover
- [ ] **W3** Add, rename, delete and drag chapters and lessons
- [ ] **W4** Editor with a `/` menu: heading, code, image, YouTube, callout
- [ ] **W5** Image upload, with limits
- [ ] **W6** Drafts save by themselves

## M3. Publish

A finished course goes public, and stays under its author's control.

- [ ] **P1** Publish and unpublish
- [ ] **P2** Edit a published course
- [ ] **P3** "My courses" list
- [ ] **P4** Admin page: newest courses with unpublish, and topics to add, rename or hide

## M4. Launch

It's safe to share, and there's something to read.

- [ ] **L1** Empty, error and "not allowed" screens
- [ ] **L2** Link previews and search engines
- [ ] **L3** Nightly backup of the database and the images, outside the server, with one restore tested
- [ ] **L4** Three real courses by members
- [ ] **L5** An alert when the site goes down, and automatic security updates on the server
- [ ] **L6** Privacy page
- [ ] **L7** Open to everyone
