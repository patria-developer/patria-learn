# Progress

One line per feature, in building order.

- **To do:** an empty box.
- **Doing:** an empty box with a `Next:` line that says the next step.
- **Done:** a ticked box with a `Proof:` line that says what was run and what it showed.

## M0. Foundation

The project runs locally and has its rules written down.

- [x] **F1** Docs
  - Proof: compared with all 23 decisions and 12 principles in the plan. Each has a home in the docs, or a feature on this board that brings it. Every link between the docs opens.
- [x] **F2** Progress board
  - Proof: 33 tests pass, 14 of them asking for files outside the docs folder. With that guard removed, 5 fail. Opened in light, dark and at 390 px wide: nothing too wide, no errors.
- [x] **F3** Platform kit: Classroom colors and components, in light and dark
  - Proof: 144 kit tests pass; with a rule broken on purpose, they fail. The kit page opens in light, dark and on a phone with no accessibility errors. The parts were compared by eye with the Classroom moodboard.
- [x] **F4** App skeleton that uses the kit
  - Proof: 16 click-through tests pass on the real site, in light, dark and on a phone. One stops the database: the page says it didn't load, and works again after a retry. No accessibility errors.
- [x] **F5** Automatic checks: every change has its note, and all styling comes from the kit
  - Proof: 20 real commits against a released version. All 18 bad ones were refused, such as a class name on a page, a missing note, or a migration dated too early. Both good ones were taken.
- [x] **F6** Editor trial: Tiptap against BlockNote
  - Proof: the same lesson in both editors: five kinds of block by keyboard and by touch, paste, undo, 300 blocks, and hostile content. Tiptap's page is half the size. The numbers are in decision 7.
- [x] **F7** Docker setup: app, database and image storage start with one command
  - Proof: one command starts all four services, in 90 seconds the first time and 13 after that. Data is still there after a stop and a start. The database and the image storage can't be reached from nginx.
- [x] **F8** Release command: back up, migrate, check, go back
  - Proof: `bun run test:release` passes: 35 results over 15 cases, among them a failed migration, one dated too early, a crash, a release killed halfway, and going back. With three guards taken out, 15 of them fail. A whole release takes about 75 seconds, and visitors miss about 0.1 seconds of it. Going back takes 4 seconds.

## M1. Read

Anyone can find a course and read it.

- [ ] **R1** Catalog with topic filter and search
- [ ] **R2** Course page
- [ ] **R3** Lesson page with previous and next
- [ ] **R4** "Intro to Git" as sample content
- [ ] **R5** Phone layout
- [ ] **R6** First version on the server, at a test address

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
- [ ] **L3** Nightly backup outside the server, with one restore tested
- [ ] **L4** Three real courses by members
- [ ] **L5** An alert when the site goes down, and automatic security updates on the server
- [ ] **L6** Privacy page
- [ ] **L7** Open to everyone
