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
  - Next: the owner follows [Going online](going-online.md), steps 1 to 8: a domain, a server, Cloudflare, storage for backups, alerts and GitHub. The scripts are ready: the whole rehearsal passes on Ubuntu 26.04 and on 24.04, 85 results each, among them a server that is gone and comes back from its backup with every row and picture.

## M2. Write

A member can write a whole course.

- [x] **W1** Sign in with Google
  - Proof: 11 site tests sign in through a practice server that speaks Google's protocol: cancelling, an address that isn't verified, another site starting a sign-in, and a copied cookie after signing out. On a production build with a broken database, no session, email address or search word reached the log. Real Google was not tried: that needs the owner's key.
- [x] **W2** Create a course: title, description, level, topic, cover
  - Proof: on the real site a course is made on a laptop screen, on a phone and with only the keyboard. Pressing the button twice makes one course. What was typed stays until the course is made.
- [x] **W3** Add, rename, delete and drag chapters and lessons
  - Proof: lessons and a chapter are dragged with a mouse and with a finger, also into another chapter, and moved by keyboard. The database then has that order, and each lesson keeps its number, so its address. Changes made while a save is on its way make nothing twice.
- [x] **W4** Editor with a `/` menu: heading, code, image, YouTube, callout
  - Proof: 21 site tests of the editor pass in light, dark and on a phone. 236 quick tests send it and the server lessons that are broken or hostile. Pasted headings, bold words and links arrive as such, tried with the real clipboard too.
- [x] **W5** Image upload, with limits
  - Proof: a photo of over 2 MB goes from the editor to a reader as WebP. Until the course is published only its author can open it, and after unpublishing nobody else can. An SVG, 10.5 MB, 12 MB, a stranger and another site are refused, and no row is left behind.
- [x] **W6** Drafts save by themselves
  - Proof: over 25 site tests of what can go wrong: a lost answer, answers that take 6 seconds, two tabs, signed out while typing, Back within a second. The text stays each time. With a frozen database, ten waiting saves no longer block the pages read after it.

## M3. Publish

A finished course goes public, and stays under its author's control.

- [x] **P1** Publish and unpublish
  - Proof: on the real site a visitor reads a course right after Publish, and gets 404 right after Unpublish. A course without a description or a written lesson is refused, and the page says what is missing.
- [x] **P2** Edit a published course
  - Proof: words typed into a published lesson were still not in the database after 6 seconds, and readers saw them after Save changes. Leaving with unsaved changes asks first, also when signing out.
- [x] **P3** "My courses" list
  - Proof: 4 site tests: the state of each course, someone without a course, someone signed out, and the list in light, in dark and on a phone without accessibility errors.
- [x] **P4** Admin page: newest courses with unpublish, and topics to add, rename or hide
  - Proof: 6 site tests and 110 quick ones. A course an admin takes off is gone for readers at once, and its author can't publish it until an admin allows it. Nobody else, a member or another site can change anything there.

## M4. Launch

It's safe to share, and there's something to read.

- [x] **L1** Empty, error and "not allowed" screens
  - Proof: 32 states were opened in light, dark and at phone width, six of them with the database or the site switched off. Each has the right status and title, and none is wider than the screen.
- [x] **L2** Link previews and search engines
  - Proof: every public page has its address, title, description and a picture that loads. A draft's address gives nothing away, and what someone searched for is never in a preview. Until the owner opens the site, each page asks search engines to stay out. Not tried: how WhatsApp or Google show it, because that needs a public address.
- [x] **L3** Nightly backup of the database and the images, outside the server, with one restore tested
  - Proof: `bun run test:backup` passes, 85 results in four groups. A night goes to a storage outside, and a restore on an empty server brings every row and every picture back, byte for byte. Among the cases: a storage that is off or damages what it gets, a lost picture, a restore whose connection drops, and one that is killed. A night took about half a minute with test data. Not tried: Cloudflare R2 itself, and a large amount of data.
- [ ] **L4** Three real courses by members
  - Next: the owner asks three members to write one, once the site is at its test address (R6).
- [x] **L5** An alert when the site goes down, and automatic security updates on the server
  - Proof: `bun run test:server` runs the real scripts on a virtual Ubuntu 26.04 and 24.04. The sign of life arrives while the site works. It stays away with the site down or the disk 93 % full, and comes back by itself after a restart. Security updates are switched on by the setup. Not tried: the mail itself, which healthchecks.io sends once the owner has an account, and updates over weeks.
- [x] **L6** Privacy page
  - Proof: opened in light, dark and on a phone without accessibility errors. What it promises was compared with the code: which data is kept, for how long, and that `forget-member` deletes a member with their courses and pictures.
- [x] **L8** A button for light and dark: light at first, and the browser remembers the choice
  - Proof: 5 site tests on a device that asks for dark: a first visit is light, and a choice stays on the next page, after a reload and in other tabs. It also works in a browser that keeps nothing. With each of 11 parts taken out, a test fails. The page for when even the header can't load was only tried by hand. With the real Dark Reader extension, 15 of 15 visits stayed as the site made them. Known: a course that doesn't exist is white for a moment before it turns dark.
- [x] **L9** Many topics, 100 lessons and long texts keep pages tidy
  - Proof: 11 site tests, on a course with 100 lessons and a preview with 40 topics. 40 topics on a phone take one row of 50 px, where they took 694 px. Lessons 2, 11 to 14, 90, 91 and 100 open with the list at the lesson. With each part of it taken out, a test fails. The tests also pass in WebKit, the engine of Safari, except two that press Tab, which doesn't reach links there by default. Not tried: Firefox, and a real iPhone.
- [x] **L10** A course with 30 chapters and 100 lessons is quick to write, and larger letters reach all text
  - Proof: 17 site tests. On a computer slowed down four times, a letter in the course's title shows after 41 ms, where it took 427. With all chapters folded the title field is 2,727 px down, where it was 10,381. With the browser's letters at twice the size, all text grows on the pages for reading, for writing and for admins. With each of 19 parts taken out, a test fails. In WebKit, the engine of Safari, 7 of the 9 tests in `writing-long.spec.ts` pass too, when the messages it logs for a page left while others still load are ignored. The other two need Chromium. Not tried: the other site tests in WebKit, Firefox, and a real phone with its keyboard open.
- [x] **L11** Search finds a course by any of its words, and nothing typed early gets lost
  - Proof: 31 of 33 likely searches find their course, where it was 21. The other two are a typing mistake and a word no course has. With 5,000 courses a search takes about 110 ms, also one of 50 words, and 600 random searches gave no error. A key pressed in the worst moment, while the page's script starts, lost nothing in 30 of 30 tries. Four tests hold a chapter or lesson that is then deleted in another tab. A printed lesson was looked at from both modes, an Arabic course on a phone and a computer. With each of more than 40 parts taken out, a test fails. One can't be shown that way: an order that React keeps today by itself. In WebKit, the engine of Safari, the writing tests pass, except those that press Tab or need Chromium, and two that press faster than a person. Not tried: Firefox, and a real phone, whose keyboard builds words in its own way.
- [x] **L12** What is pasted into a lesson arrives as it was
  - Proof: 7,600 pieces of real code were pasted and none was changed; before, 1,476 were. Blocks are offered for 208 of 210 READMEs, and for about 1 in 13 pieces of code, where the offer changes nothing. 302 READMEs and other documents turned into blocks without losing a word, and 2,088 web pages without losing text. 30 odd texts of up to 100,000 letters each end within 1.5 seconds. Code was pasted from the real pages of GitHub, React and Python. With each of more than 40 parts taken out, a test fails. Not tried: Google Docs and Word themselves, only what their copies look like.
- [x] **L13** Pictures and videos can be seen in dark mode and on paper
  - Proof: the site tests read the colors from the screen: white behind a drawing with black lines, whether it loads before or after the page's script, and no white box before that or in the place of a video whose player is blocked. The link is there on the page, and the address on paper. The letters of 19 names, also Chinese, Japanese and with a flag, are tested. With each of 17 parts taken out, a test fails. Not tried: a video that really plays.
- [x] **L14** Courses can be filtered and sorted, and wide screens are used
  - Proof: with 150 random sets of courses, 2,184 counts were compared with the list behind them and all were right. With 5,250 courses and 41 topics every filter, order and search that was timed answers in 26 to 339 ms. On 12 pages, wide and on a phone, no letter is cut off, where it was 61 times. The footer is 42 px high, where it was 81. With each of 39 parts taken out, a test fails. Not tried: Firefox, and a real phone.
- [ ] **L7** Open to everyone
  - Next: after R6 and L4 the owner sets `OPEN_TO_SEARCH=yes` and releases. [Going online](going-online.md) has the steps.

## M5. A new look

The site looks and moves like the prototype in [docs/prototype/](prototype/index.html). Its rules are in [rules.html](prototype/rules.html), and the steps in [build-plan.html](prototype/build-plan.html). N1 to N9 change only how the site looks and moves. N10 to N16 each need one change on the server.

- [x] **N1** Colors, type and corners
  - Proof: `bun run check` passes, `bun run test` passes 1795 tests, `bun run test:site` passes 228 tests (2 skipped). The catalog, a course, a lesson, the sign-in page, My courses, both editors, the admin page and `/kit` were opened at 2048, 1280 and 390 px, light and dark: none is wider than the screen, their text is only in the six sizes, and fields on a phone are 17 px. A focused field and the lesson editor showed the 2 px ring in both modes. The kit's contrast tests hold every pair of the rules page; the closest is the edge of a field, 3.23 to 1 in light.
- [x] **N2** Header, footer and signing in from a panel under the header
  - Proof: Signing in from the panel on a lesson lands on that lesson, signed in; the panel opens without JavaScript and closes with Escape, a press outside or the focus leaving; "/" puts the cursor in the search; the header fits from 320 to 2048 px for a visitor and an admin (18 cases measured). The 12 sign-in tests pass, among them cancelling, an unverified address and a copied cookie. Not tried: Firefox, Safari, a real phone, a screen reader. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped). The main pages were photographed as a visitor, a member and an admin at 2048, 1280 and 390 px, light and dark (96 pictures): none is wider than the screen.
- [x] **N3** The catalog's cards, rows and filters
  - Proof: The catalog keeps its addresses and works without JavaScript: topics with counts in one row, level and order as lists of links, covers or rows remembered in the browser, and an empty result that offers a way out. With 5,250 published courses the server answered the catalog in 51 to 57 ms, a search in 59 to 80 ms. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N4** The front table: the newest course on top of the catalog
  - Proof: The newest course is on top with its outline and "Start reading"; after a lesson of it was read, the button says "Go on with lesson N of M", and for another course a block says where the reader was. The page arrives with "Start reading", and the remembered lesson is not fetched ahead (`e2e/reading-catalog.spec.ts`). With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N5** The course page
  - Proof: The course page has its cover and facts at the left and its lessons at the right, in columns for a long course; "Go on with lesson N" and "You stopped here" come from the reader's browser. The reading tests pass with 100 lessons, a 120-letter title and no JavaScript; a draft, an unpublished and a missing course still give the same answer. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N6** The lesson page
  - Proof: On a wide screen the lesson runs from side to side: outline, text of 552 px, and what comes next. Code has "Copy", a lesson written right to left runs that way, and the last lesson ends on the finished panel. axe finds nothing on the lesson pages; on paper only the lesson is printed. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N7** Answers to what people do: saving, sending, asking, and pages for nothing, an error and "not allowed"
  - Proof: A button that sends keeps its width and says what it does ("Creating course" stayed 173.7 px wide), can't be pressed twice and keeps the focus; a dialog has its title as its name and gives the focus back. Not found is 404, refused 403, an error 500, as before. A link within the site moves once with the header and footer standing still, Back never moves, and nothing moves for people who turned movement off (`e2e/movement.spec.ts`). With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N8** My courses, and a new course that starts with its outline
  - Proof: A new member gets from "Write a course" to the first word of a lesson in 5 presses and 3 typed fields at 1280 px (10 and 3 before), 6 presses on a phone. A course made from its title alone has no topic: it is in no reader's or admin's list, publishing is refused by the server and by the database, and "Choose a topic." leads to the field. Dragging, two tabs, a lost answer and leaving with changes pass as before. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N9** The lesson editor and the admin page
  - Proof: The lesson is written as it will be read, with the outline beside it and one primary button on the page; an empty lesson opens with the cursor in its text. The text keeps its width when the focus leaves (552 px both ways), so a button under a picture is where the press lands. The admin page's 9 tests pass: nobody but an admin changes anything, and after a press one line says what happened and takes the focus. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N10** Shelves on the catalog: the newest courses of each topic
  - Proof: With nothing asked, the catalog shows a shelf for each topic with its four newest courses and "All N", in one question to the database (16 ms with 5,000 courses, in the tests' database); a course of a hidden topic stands on a last shelf, and a shelf's count and its link say the same number. Removing each of four guards makes a test fail. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N11** A member's courses behind their name
  - Proof: An author's name leads to `/?author=<member id>` with their published courses and a way back; an id nobody published under is not found. The id is not the email address, and the privacy page says so. Removing each guard (published, the author filter, counts, the address pattern) makes a test fail. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N12** The lesson a search matched
  - Proof: A search result says which lesson matched ("Lesson 2: Your first commit") and links to it; only lessons a reader can open are named. Search took 160 ms before and 160 to 169 ms after, with 5,000 courses in the tests' database. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N13** More courses under a course and after the last lesson
  - Proof: Under a course's lessons and after its last lesson stand up to four more courses: the same topic first, then the newest, never the course itself, and "All N in <topic>" only for a topic that isn't hidden. Removing each of 6 guards makes a test fail. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N14** A course's own cover picture, placed by dragging
  - Proof: An author uploads a picture, drags and zooms it by mouse, finger or keys, and saves; the frame, the card in the catalog, the course page and the rows place it by one rule (`cover-placing.ts`) and showed the same position and zoom. Nobody but its author can load the picture of a course that isn't published; removing each of 19 guards makes a test fail. Not tried with a photograph from a camera. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N15** The admin page searches every course, and sorts
  - Proof: The admin page searches both lists by title or author, orders them by newest, title or author, and "Show more" is a link, so it works without JavaScript. Drafts and courses their authors unpublished are in neither list; removing each of 13 guards makes a test fail. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).
- [x] **N16** A caption under a lesson's picture
  - Proof: A picture in a lesson can have a caption of up to 500 letters, shown under it in its own writing direction, changed in the picture's dialog and copied with the picture. `e2e/images.spec.ts` follows it from the editor to a reader, also in Arabic. With every step of M5 joined, `bun run check` passes, `bun run test` passes 2071 tests, `bun run test:migrations` applies all 6 migrations and `bun run test:site` passes 262 tests (2 skipped).

## M6. Versions from GitHub

GitHub makes a version: it tests it, builds its image and writes down what is in it. The owner chooses which version runs on the server, from the PC.

- [x] **G1** Every pull request and every push to `main` is checked on GitHub
  - Proof: On its own pull request `.github/workflows/checks.yml` ran the automatic checks, the quick tests, the migrations test and the click-through tests on GitHub's Linux: 262 passed, 2 skipped. The first run failed two click-through tests. One counted arrow presses from a list into the paragraph before it, which differs between Windows and Linux, and now selects by position. The other, a card's topic and level in one row on a phone, passed on the next run without a change, so why it failed once isn't known; it now reports the distance it measured.
- [x] **G2** `bun run release` only puts a version on the server
  - Proof: `bun run test:server` makes three versions with `bun run cut` and puts them online with `bun run release`: all 72 checks pass. In it a number without a tag is refused, the site stays as it was while a version is made, `latest` takes the newest one, and with the image deleted the release builds it again from the tag. In a throwaway copy of the repository, `bun run cut patch` made 0.1.0 with every test for real, and `bun run release latest` started it on the PC; an image built from that tag has the same layers as the tested one. On Linux, with nobody to ask, the same command made 0.1.0 with the click-through left out, because that machine lacked a library the browser needs. `bun run test` passes 2105 tests, 38 of them on the numbers, the refusals and a dry run that changes nothing. `bun run test:release` passes 72 checks and `bun run test:site` 262 tests (2 skipped).
- [x] **G3** A Release button on GitHub cuts a version: tests, image, notes, tag
  - Proof: The button made version 0.1.0 for real. Every step of the run passed: `bun run cut patch` on GitHub's Linux, the image to `ghcr.io`, the commit "Version 0.1.0" and the tag `v0.1.0` to `main` in one push, and the entry under Releases with the notes. Before that, the workflow's own pull request ran it twice without keeping anything. The check on the version's commit then failed in `bun run test:migrations`: with a version to compare with for the first time, it loaded that version's sample data statement by statement, and the file needs one transaction. It loads it that way now and passes.
- [x] **G4** The server gets the image GitHub built
  - Proof: `bun run test:server` passes all 79 checks. In it a registry of its own stands in for GitHub's: with the PC's image of a version deleted, `bun run release` fetches it and releases it, visitors get it, and the image on the server has the ID of the one that was tested, also on a second, empty server. When nothing listens at the registry's address, or the repository has no `origin` on GitHub, the release stops and names `--build-here`; in the first case the files, containers and images on the server stay as they were. With `--build-here` it builds from the tag and releases. `bun run test` passes 2132 tests and `bun run test:release` 72 checks. From ghcr.io for real: with the image of 0.1.0 not on the PC, `bun run release 0.1.0` fetched the one the Release button made and started it. The image and the running container have the ID that GitHub's run printed when it built it (`sha256:5c1b332b…`), and `/api/health` answered as version 0.1.0. The package was private: asked by nobody, or by a sign-in that may not read it, ghcr.io answered 403 and the release stopped with every image and container as before; with Docker signed in with a token of the scope `read:packages` it fetched. A version ghcr.io doesn't have is answered with "not found".
- [x] **G5** The docs and every example say how a version is made and that the first is 0.1.0
  - Proof: A search of the tracked files for other version numbers in examples and for "released so far" and "released yet" leaves only the restore script's `--version 0.3.0`, which is a later version on purpose. The README, `architecture.md` and `going-online.md` name both ways to make a version. `docs/changes.md` opens with "Every version made so far". `bun run release` asks GitHub for new tags first: a test makes a version in another copy and finds its tag, with the files untouched.

## M7. Files

A lesson can give readers a file to keep.

- [x] **D1** A file to download in a lesson: PDF, Word, text, Markdown and CSV
  - Proof: On the built site behind nginx, `e2e/files.spec.ts` takes a PDF from the editor to a signed-out reader's downloads, under the card's name and byte for byte. After unpublishing, the reader gets nothing and the author still gets the file. It adds every kind from the `/` menu, by drop and by paste, and a file a lesson doesn't take is refused in words before anything is sent. Sent anyway, the server refuses it too: nginx stops 22.5 MB, and 20,000,000 bytes reach the app. With an upload slowed to half a megabyte a second, the bar says how far it is and can stop it, and a writer who went on in the text or the title keeps the keyboard and their place. `bun run test` passes 2804 tests, `bun run test:site` 267, `bun run test:release` 72 checks, `bun run test:backup` 86 and `bun run test:server` 81. In the last two a file goes through a night's backup and comes back on an empty server byte for byte, and in the server rehearsal a 20 MB file gets through HTTPS while one of 22.5 MB is refused by nginx. `bun run test:migrations` adds `images.kind` to an empty database and to version 0.1.0's with sample data, where every row keeps what it held. Of 150 faults planted one at a time, the tests caught 149, and the one left changes no answer. 185 of 185 real Word documents are taken, and two with macros are refused. The card was looked at in light and dark at 320, 390, 1280 and 2048 pixels, the lesson pages at 390, 1280 and 2048. What was measured and what was not tried is in [decision 17](decisions/017-files.md).

## M8. Roles

Every member is a student or a mentor, and an admin says who is a mentor. [Decision 18](decisions/018-roles-student-mentor-admin.md) has the rules. A2 and A3 go online in the same version. The numbers behind "issue" are those on GitHub.

- [x] **A1** The rules for roles and mentorship, before any code (issue 26)
  - Proof: `bun run check` opens every link between the docs and finds none broken. The tables in `architecture.md` cover a visitor, a student, a mentor with their own and with another's things, and an admin, for courses, roles and mentorship. Each table, address and limit that issues 27, 28 and 31 to 34 name was looked up in the docs one by one. The review tried the locks of decision 19 on Postgres 18.7: of six bookings one student sends at once three are stored, and two mentors who book each other don't block each other.
- [ ] **A2** Student and mentor as roles, checked on the server (issue 27)
  - Next: it is built. Run `bun run test:site`, `bun run test:migrations` and `bun run test:server` on it. It can only go online together with A3, or no new member can write.
- [ ] **A3** Asking to become a mentor, and the admin's answer (issue 28)
  - Next: it is built. Run `bun run test:site` and `bun run test:migrations` on it, together with A2.

## M9. Mentorship

A student finds a mentor and books a session. [Decision 19](decisions/019-mentorship-booking.md) has the rules.

- [ ] **B1** Kit parts for mentors, availability and booking (issue 30)
  - Next: the first part is built: a mentor's card, the list of cards, the top of a mentor's page, and the state of a session. Run `bun run test:site` on it. Then the editor for a mentor's hours, the picker for a free time, and the list of sessions, each a change of its own.
- [ ] **B2** A mentor's page, and the list of mentors (issue 31)
  - Next: the page and its editor are built. Build `/mentors`, the list with its filters, and then the admin's button to suspend a page.
- [ ] **B3** Availability, and the free slots worked out from it (issue 32)
- [ ] **B4** Booking a session, never twice the same time, and a file for the calendar once it is confirmed (issue 33)
- [ ] **B5** The sessions of a student and of a mentor, and mail when the server has a mail server (issue 34)

## M10. Learning

A course says what it teaches, and a student keeps their place in it. C1 needs nothing of M8 or M9.

Issues 35 to 39, 41 to 45 and 47 ask for more. Each gets a line here when [product.md](product.md) describes it.

- [ ] **C1** What a reader will learn, on the course page (issue 29)
- [ ] **C2** Saved courses, and the lessons a student finished (issue 40)
  - Next: it is built. Run `bun run test:site` and `bun run test:migrations` on it.
- [ ] **C3** A student's own notes and marked lessons (issue 46)
  - Next: it is built. Run `bun run test:site` and `bun run test:migrations` on it.
