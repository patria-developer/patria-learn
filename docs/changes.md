# Changes

Every version made so far, newest first. A version in this list exists; whether it is online, the server says. What's coming next is in [next-release](next-release/).

## 0.2.0, 26 December 2026

### D1. Files in a lesson

- **New:** a lesson can hold files for readers to download: a PDF, a Word document (`.docx`), or a `.txt`, `.md` or `.csv` file of up to 20 MB. The writer picks "File" from the blocks, or drops the file on the text, and names it on its card. Readers get a card with the name, the kind, the size and "Download". A file shares the member's 100 MB with their pictures.
- **Database:** adds the column `images.kind`: empty for a picture, the kind for a file. Nothing is removed.
- **For builders:** a file is stored as it was sent and only handed out as a download. Why, which kinds, and what was measured is in `docs/decisions/017-files.md`. A new kind goes into `packages/web/src/file-kinds.ts` with its check in `file-check.ts`, and into `fileKinds` of the kit's `LessonFile`. The kit's `LessonEditor` takes four more props: `onUploadFile`, `fileTypes`, `maxFileName` and `maxFileBytes`. nginx lets 21 MB through on `/api/files`, and so does the server's nginx in front of it.

### G4. The image of a private package

- **Changed:** when the image store refuses the image of a version, `bun run release` now names both ways on: sign Docker in (`docker login ghcr.io`, with a token that may read packages), or make the package public. It used to say only that the package has to be public.
- **For builders:** a private package works. See "Putting a version online" in `docs/architecture.md`.

## 0.1.0, 25 December 2026

### F1. Docs

- **New:** the rules and docs of the project. Start at `AGENTS.md`.
- **For builders:** `docs/product.md` has one agreed name for each thing. Use those names in code and on screen.

### F2. Progress board

- **New:** `bun run docs` shows `docs/progress.md` as a To do, Doing and Done board, and every other doc as a page. Pages are made from the Markdown on each request, so there is nothing to rebuild.
- **For builders:** a `Next:` line moves a feature to Doing. A tick needs a `Proof:` line. The board says so when one is missing.
- **For builders:** the colors now live in `packages/platform-kit/src/styles/tokens.css`. The board already uses them.
- **Sharing:** the server only gives out files inside `docs/`, so it is safe to share its port instead of the project folder.

### F3. Platform kit

- **New:** 43 parts in the Classroom look, from buttons and form fields to course cards and lesson pages. Each works in light and dark, and on a phone.
- **For builders:** import each part from its own file, such as `@patria/platform-kit/parts/button`. Then a page only downloads what it uses. They take no class names and no styles, so a page can't restyle them.
- **For builders:** the live previews are at `/kit`. A new part needs a preview, or its test fails.
- **For builders:** shadcn's own files don't follow our rules. After `shadcn add`, rebuild the part on our colors. The tests catch what's left.

### F4. App skeleton

- **New:** the site runs. It has an empty catalog, the live kit page at `/kit`, and designed error and "not found" screens.
- **Database:** adds the `topics` table with Frontend, Backend, Mobile, Design, English and Other.
- **For builders:** read topics with `listTopics()` from `packages/web/src/server/topics.ts`. It leaves out hidden ones.
- **For builders:** a page is sent once its data is there, so don't add a `loading.tsx`. [Decision 8](decisions/008-pages-arrive-complete.md) says why.
- **For builders:** give a page's `Page` part its `name` only once its data is loaded. A release looks for that name.

### F5. Automatic checks

- **New:** `bun run check` looks at six things: every commit has its note, all styling comes from the kit, migrations are in order and only add, the progress list has its proof, the docs are in shape, and the types fit.
- **For builders:** Git runs the checks and the quick tests before every commit, once you've run `bun install`.
- **For builders:** a migration that removes, renames or tightens something is refused. When one is safe, put `-- safe because: <reason>` right above that statement.
- **For builders:** stage everything you changed before you commit. The checks look at the folder, so it must hold what gets committed.
- **For builders:** a `git revert` needs a reason too: commit it yourself with a `no note:` line.

### F6. Editor trial

- **Decided:** lessons are written in Tiptap. The numbers and the rules for W4 are in `docs/decisions/007-editor.md`.
- **For builders:** both trial editors were deleted once the real one was there. They are in Git, in the commit "test(editor): try Tiptap against BlockNote (F6)".

### F7. Docker setup

- **New:** `bun run up` starts nginx, the site, the database and the image storage with one command. `bun run dev` runs the site with instant reload on the same database.
- **New:** `bun run test:site` starts a throwaway copy of all of it and clicks through the pages.
- **For builders:** settings files with random passwords are made for you in `deploy/`. They are never committed. When a new setting comes along, your file gets it by itself.
- **For builders:** reach the image storage through `packages/web/src/server/storage.ts`. It works with any S3-compatible storage.
- **Good to know:** all of it together uses about 210 MB of memory when idle, and 470 MB after 3,000 catalog pages at 180 a second.

### F8. Release command

- **New:** `bun run release 0.1.0` puts a version online: it backs up, migrates, confirms, switches and opens the pages. It goes back by itself when a page fails. `bun run release back` goes back by hand.
- **New:** `bun run test:release` tries every bad case on a throwaway copy: a failed migration, one that is dated too early, a version that crashes, a missing setting, a failed backup, a release killed halfway, and more.
- **New:** each version keeps the `compose.yml` and `nginx.conf` it was released with, so going back brings those back too. A change in one of them needs a new version number.
- **For builders:** the steps are in `docs/architecture.md` under Releases. Only the owner decides when to release.

### G2. A version is made first, then put online

- **New:** `bun run cut patch` makes the next version and puts nothing online: it tests the commit, builds the image, clicks through it, moves these notes to `docs/changes.md` and sets the tag. `minor`, `major` or a number such as `0.3.0` work too. The first version is 0.1.0, whichever word you use. `--dry-run` only says the number, the commit and the notes.
- **Changed:** `bun run release 0.1.0` only puts a version that is made online. It no longer tests, moves notes or sets a tag, and it refuses a number that has no tag. `bun run release latest` takes the newest version. `bun run release back` is as before.
- **Changed:** a tag and an entry in `docs/changes.md` now say that a version exists, not that it is online. The commit of a version is called "Version 0.1.0".
- **For builders:** to go online, run `bun run cut patch` and then `bun run release <that number>`. The steps are in `docs/architecture.md` under "Versions and releases", and the reasons in [decision 16](decisions/016-version-then-online.md).

### G3. A Release button on GitHub

- **For builders:** a version can be made on GitHub: Actions, Release, Run workflow. It runs `bun run cut` on main with the word or number you give it. Without "for real" it runs everything and keeps nothing. For real it keeps the image at `ghcr.io/<owner>/<repository>:<version>`, sends the version's commit and tag to main and lists the version under Releases. Nothing goes online: that stays `bun run release <version>` on a PC.
- **For builders:** for real it needs the variable `RELEASE_BY` (who may press it) and the secret `RELEASE_TOKEN` (the token of an admin) in the repository's settings.

### G4. The server gets the image GitHub built

- **Changed:** when this PC doesn't have the image of a version, `bun run release` fetches it from where GitHub keeps it (`ghcr.io/<owner>/<repository>:<version>`) and sends it to the server as before. It used to build it again from the tag.
- **Changed:** when the image can't be fetched, the release stops, changes nothing and says why.
- **New:** `bun run release 0.1.0 --build-here` builds the image on this PC from the version's tag instead. Use it when GitHub can't be reached, or doesn't have the image, such as for a version made on another PC.
- **For builders:** `PATRIA_IMAGES` names another place to fetch from. See "Putting a version online" in `docs/architecture.md`.

### G5. Versions in the docs

- **For builders:** `bun run release` asks GitHub for new tags before it looks for the version. A version made with the Release button can go online from a PC without a `git pull` first.
- **For builders:** the README says how a version is made and put online. `docs/changes.md` lists every version that was made; whether one is online, the server says (`bun run server status`).

### L1. Empty, error and "not allowed" screens

- **New:** `/admin` tells a member who isn't an admin that only admins can open it, and what they can do instead.
- **Fixed:** the short message while the site itself is down, also for a moment during a release, can be read on a phone.
- **Fixed:** every message about something that didn't get saved says why, and stops showing once it's no longer true.
- **For builders:** an answer that isn't the site's own, such as a page of nginx or Cloudflare, comes back from `change()` as `too-long`, `blocked` or `offline`. Give each a sentence.

### L10. Writing long courses, and larger letters

- **New:** the chapters in the course form fold, one by one or all at once. A folded chapter shows how many lessons it has, and whether a title in it is typed but not added. A lesson can be dropped on it: it goes to the end, and the chapter opens. When the author comes back from a lesson, the chapters are as they were. A reload unfolds them all.
- **Changed:** typing in the form of a course with 100 lessons no longer lags. Adding, folding and moving are faster too.
- **Fixed:** on a phone, the page could jump away under a lesson that was being dragged, right after a chapter or lesson was added.
- **Changed:** when a reader sets larger letters in the browser, all text grows, and the boxes around it too. Before, titles, buttons and badges stayed small.
- **Changed:** the courses an admin took off are shown 20 at a time.
- **Changed:** in a lesson, a list deep inside other lists no longer makes the page wider than a phone.
- **For builders:** `bun run check` stops text sizes in pixels in the kit. Use `rem`. `takenOffCourses` now gives a page of courses, like `newestCourses`.

### L11. Search that finds more, and nothing typed gets lost

- **Changed:** search also looks at the titles of lessons, and shows the closest courses first. Signs around words, curved quotes and dashes no longer hide a course.
- **Fixed:** what was typed before a slow phone had loaded the whole page got lost. It is kept now, on the page for a new course, its form and a lesson. Changes that the tab still has from an earlier visit go first: what a new course had comes back, and for an existing one they are offered.
- **Fixed:** the course form crashed when a chapter or lesson was deleted in another tab while it was being dragged.
- **Fixed:** after going back in the browser, the search field showed the words of a later search.
- **Changed:** when a course can't be published yet, the answer names only what the page sees missing.
- **Changed:** a printed lesson is dark words on white, also in dark mode, without the list of lessons and the buttons. Code used to come out pale grey.
- **Changed:** titles in a language written from the right, such as Arabic, start at the right in fields too, and no longer mix with the number or the words before them.
- **Changed:** with the high contrast colors of Windows, the editor shows which button is on and which block is chosen.
- **For builders:** `lib/early.ts` in the kit has `useTypedEarly` for a field that keeps its value itself. `PageHeader` has `within`, for the title of the chapter behind "Lesson 3 of 5". [Design](design.md) says what to do with titles, fields and paper.

### L12. What you paste into a lesson arrives as it was

- **New:** when pasted text looks like Markdown, such as a README or an answer copied from an AI chat, the editor offers to turn it into headings, lists, links and code. One step back brings the text again.
- **Changed:** until then pasted text keeps all its signs. Only its empty lines go, and an address becomes a link. The editor used to take signs out: `__init__` became a bold "init", and `**` in code disappeared.
- **Fixed:** code copied from a web page came with the name of its language and the words of its copy button, or lost its line ends. Changed lines on GitHub arrive as code, without the numbers.
- **Changed:** a lesson has no tables, so each row of a pasted table is a line, `Key | Does`. Its cells used to run into each other.
- **Fixed:** text from Google Docs brought empty lines along.
- **Fixed:** after pasting at the end of a long lesson, the cursor was behind the bar with "Save".
- **Changed:** messages of the editor, such as the one about a picture that was left out, stay in sight in a long lesson.

### L13. Pictures and videos in dark mode and on paper

- **Fixed:** a drawing with black lines on nothing, as many diagram tools save it, could hardly be seen in dark mode. A picture in a lesson has white behind it there. White lines on nothing now show in neither mode; before, they showed only in the dark.
- **Fixed:** in dark mode the place of a video was a white box until YouTube's player had loaded.
- **New:** below each video is a link to it on YouTube, for who can't play it on the page. On paper its address stands there, instead of an empty box.
- **Fixed:** the letters of an avatar leave out signs and what is in brackets: "RP" for "Rina Putri (she/her)", not "R(".

### L14. Filters, sorting and a calmer look

- **New:** the catalog can be filtered by level as well as by topic, with both together or one at a time. On a wide screen the filters stand at the left, and each choice says how many courses it shows. On a phone they are two rows to swipe.
- **New:** the catalog can be sorted: newest, A to Z or shortest. A search shows the closest courses first, unless you pick another order.
- **New:** in My courses you can look at only the drafts, or at another state. Admins can search the published courses by title or author.
- **Changed:** wide screens are used. The catalog shows four courses next to each other. A course's lessons stand next to what it is about, also while writing it, and an admin sees the topics next to the courses.
- **Changed:** the footer is one quiet line, half as high. The site no longer repeats that reading is free and needs no account, also not in the picture that apps show for a link.
- **Fixed:** the tail of a "g" was cut off in the labels on a card, and the accent of an "É" in its title and the author's name.
- **Fixed:** the page where a lesson is written had two main buttons. "Next" is a quiet one there now.

### L2. Link previews and search engines

- **New:** a link to the catalog, a course, a lesson, sign-in, privacy or the kit shows a title, a description and a picture in chat apps. The picture is one of four, one for each cover.
- **New:** `robots.txt` and `sitemap.xml`. Search engines are asked to stay out until the owner sets `OPEN_TO_SEARCH=yes`. Then the sitemap lists published courses and lessons (at most 50,000 addresses).
- **New setting:** `OPEN_TO_SEARCH`, `no` or `yes`. A settings file without it means `no`.
- **For builders:** a new public page gets its tags from `pageTags()` in `packages/web/src/server/link-tags.ts`. Never build an address from the request.
- **For builders:** when a cover or the logo changes, run `bun scripts/preview-pictures.ts` against a running site and commit the four files in `packages/web/src/previews/`.

### L3. Backups and restore

- **New:** `deploy/nightly.sh` backs up the database and the pictures to storage outside the server, and says whether it worked. [Decision 15](decisions/015-backups.md)
- **New:** `deploy/restore.sh` lists the backups and brings one back: `latest`, a day or a time. Over data that is there only with `--replace`, which makes a dump first. What it prints also goes to `restore.log` on the server (`bun run server logs restore`).
- **New:** `ops forget-member <email> [--yes]` shows what a member has, and with `--yes` deletes it (part of L6). On a server: `bun run server forget-member …`.
- **Settings:** `BACKUP_S3_ENDPOINT`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_S3_BUCKET`, `BACKUP_S3_REGION`, `BACKUP_S3_PROVIDER` and `BACKUP_ALIVE_URL`. The site itself doesn't read them.
- **Database:** nothing new.
- **For builders:** `bun run test:backup` runs both scripts against a storage that misbehaves. Run it after a change to them.

### L5. Alerts and updates

- **New:** every 5 minutes the server opens its own public address and sends a sign of life to `ALIVE_URL` when the database and the pictures work and the disk is under 90 % full. When the signs stop, that service mails the owner.
- **New:** security updates of Ubuntu and Docker install themselves, with a restart at 04:30 when one needs it.
- **For builders:** `deploy/alive.sh`, run by `deploy/patria-alive.timer`.

### L6. Privacy

- **New:** `/privacy`, linked from every page's footer: what is kept, why, who sees it, how long, and how to have it deleted.
- **New setting:** `CONTACT_EMAIL`, shown on that page. May be empty.
- **For builders:** every sentence on the page is true for the code and `deploy/` today. A change to what is stored, logged, backed up or loaded from another site changes the page in the same commit.

### L8. Light and dark

- **New:** a button in the header switches between light and dark, and the browser remembers the choice. Other tabs of the site that are open follow.
- **Changed:** the site starts in light. Before, it followed the device and couldn't be changed. The browser extension Dark Reader leaves the site alone. The docs and the progress board (`bun run docs`) are always light.
- **For builders:** `ModeSwitch` in the kit is the button, and `lib/page-mode.ts` is the one place that sets the mode of a page. In a site test, `showIn(page, "dark")` shows a page in dark. `colorScheme` no longer changes anything.

### L9. Long texts and long lists

- **Changed:** on a phone the topics are one row to swipe, and the row fades out while there is more. It opens at the chosen topic.
- **Changed:** the list of lessons stays next to the page while you read, scrolls by itself and opens at the current lesson. On a phone the open list takes at most 70 % of the screen's height.
- **Changed:** a course card cuts off a title after two lines, and a long topic or author's name after one. The level and the number of lessons always show.
- **Good to know:** without JavaScript nothing fades, and both open at their start. On a slow computer the first page shows the list at its start for a moment, and then moves to the lesson.
- **For builders:** `ScrollToCurrent` in the kit makes a box that opens at the link with `aria-current="page"`. The course with the very long title in `packages/web/sample-data.sql` now has 100 lessons. `docs/design.md` says what is cut off where.

### N1. Colors, type and corners

- **Changed:** every page has the colors of the new look: white in light, deep blue in dark, darker edges on buttons and fields, and a softer red in dark.
- **Changed:** text comes in six sizes. Buttons, fields and labels are a little larger, lesson text is 17 px, and a field on a touch screen is 17 px.
- **Changed:** plain corners are 8 px, cards have no shadow, and everything has the same focus ring, also fields.
- **Changed:** the pictures that apps show for a link have a white ground.
- **For builders:** use `text-meta`, `text-ui`, `text-read`, `text-card-title`, `text-h2` and `text-title`; `bun run check` stops other sizes. [design.md](design.md) says which prototype name is which kit token. New: `--destructive-soft`, `--success`, `--brand-ink`, `shadow-dialog`, `rounded-leaf-cover` and `rounded-leaf-front`, none used by a page yet except `shadow-dialog`.

### N10. Shelves on the catalog, the server's part

- **New:** the server can give the newest courses of each topic at once, with the newest course and what is inside it. No page shows this yet.
- **For builders:** `catalogFront()` in `server/courses.ts` is for the catalog when nothing is asked of it. It gives `{ front, alsoNew, shelves }`:
  - `front`: the newest published course, or `undefined` when there is none. A card as `listPublished` gives it, plus `chapters`, each `{ id, title, lessons: { id, title }[] }`. Make addresses with `coursePath` and `lessonPath`.
  - `alsoNew`: the next three newest cards.
  - `shelves`: `{ topic, courses, total, inTopic }` for every topic that isn't hidden, in the admin's order, also an empty one. `courses` are the newest six; the page shows the ones that fit in one row. A course in a hidden topic stands on a last shelf with `topic: undefined`. `total` counts the shelf, and `inTopic` what `?topic=` shows of it: the two are the same on every shelf with a topic.
  - A card's `topic` is the course's own, also when that topic is hidden. On a shelf, say the shelf's name.
- **New, on the page:** with nothing asked, the catalog shows a shelf for each topic with one row of its newest courses, up to six on a wide screen, and "All N" for the rest. Short shelves share a row, and a shelf alone on its row takes all of it, and an empty topic keeps its invitation. A filter, a search, a member, another order or a page number from 2 shows the list with pages, as before.
- **For builders, on the page:** `Shelves`, `Shelf` and `Invite` are in the kit's `shelf.tsx`.

### N11. A member's courses, the server's part

- **New:** the server can keep the catalog to one member's courses, together with topic, level, search and order. No page shows this yet.
- **For builders:**
  - In the address a member is `?author=<id>`, their id and not their name. Read it with `authorFrom` from `address.ts` and make it with `catalogPath({ author })`. Every card and `publishedCourse` now have `authorId`; it is `null` for a course that no member wrote, so show the name without a link then.
  - Pass it on: `listPublished({ author, topicId, level, search, sort, page })` and `countPublished(search, author)`.
  - `publishedAuthor(author)` gives `{ id, name }` for the top of the list, or `undefined` when nothing of theirs is published. Answer that with a 404, also for an `?author=` that `authorFrom` refuses.
  - Keep `author` in what the filters, the search box, the order and the page links send along, and in the canonical address of `pageTags`.
- **New, on the page:** an author's name on a card and on the front table leads to `?author=<id>`: their courses under their name, with a way back to all courses. The privacy page says so.
- **For builders, on the page:** the sample courses' authors have members now, except "Patria Developer", so their names are links. Only Rina, Dimas and Admin Sari can sign in.

### N12. The lesson a search matched, the server's part

- **New:** a search sends along the lesson it matched in each course. No card shows it yet.
- **For builders:** call `listPublished({ search, … })` as before. A course whose readable lessons have a word of the search in a title now has `lesson: { id, title, number, href }`, so a card can say "Lesson 2: Your first commit". `number` counts the lessons readers see, as the lesson's own page does. Without a search, or when no lesson title has a word of it, there is no `lesson`. Of several, it is the first with a word that the card doesn't have, and otherwise the first with any word.
- **New, on the card:** a search result says which lesson matched, such as "Lesson 2: Your first commit", with the word marked and linked to that lesson.

### N13. More courses

- **New:** the site can find up to four other published courses for a course: first of its topic, the newest first, then the newest of other topics. The course page and the end of the last lesson show them.
- **For builders:** call `moreCourses(courseId)` from `server/courses.ts`, on the course page and after the last lesson. It gives `{ courses, topic: { id, name, hidden }, inTopic }`, or `undefined` when the course isn't published. `courses` are catalog cards. `inTopic` counts every published course of the topic, this one too, for "All 13 in Other". Don't link to a topic that is `hidden`: the catalog has no page for it. When no card has `topic.id`, head the list with something else than the topic's name.
- **Changed:** the list is named after the topic when its cards are from that topic, and then shows only those. It links "All N in <topic>" when the topic is not hidden. With no course of the topic it shows "Newest courses".

### N14. A course's own cover picture

- **New:** an author gives a course its own cover picture. "Change the cover" on the course's page leads to `/my-courses/12/cover`: upload or drop a picture, drag and zoom it, or pick a default cover. A published course shows the new cover to readers once "Save changes" is pressed on that page.
- **New, the server:** it keeps the picture and where it sits. The picture goes through the same upload as a lesson's picture, with the same limits, the same 100 MB and the same refusals. Only its author can load it until the course is published.
- **Database:** adds `courses.cover_image`, `cover_across`, `cover_down` and `cover_zoom`, and a trigger on `images` that keeps a picture a course shows as its cover (migration `0004`). The trigger also holds for the previous version after going back. Nothing is removed.
- **For builders, upload:** `uploadImage(file)` in `packages/web/src/upload-image.ts` gives `{ id, width, height }`. This changes nothing on the course. Show the picture from `/images/<id>`.
- **For builders, place and remove:** send `PUT /api/my-courses/<course>/cover` with `{ revision, save, by, cover, picture }`, like the other saves. `cover` is the default cover, and `picture` is `{ id, across, down, zoom }`, or `null` for none. `across` and `down` are 0 to 100 and `zoom` is 1 to 3: the server brings other numbers inside. The answer is `{ ok, revision, picture }`.
- **For builders, when readers see it:** only after that save. A published course takes it only with `by: "hand"`, so it belongs behind "Save changes". The save moves the course's `revision` on.
- **For builders, show:** `picture` is `{ id, src, width, height, across, down, zoom }`, or `null` for the default cover `cover`. It comes with `listPublished`, `publishedCourse`, `publishedLesson().course`, `myCourses`, `myCourse` and `newestCourses`. Not with `takenOffCourses`: an admin can't load the picture of a course that isn't published. Another query on `courses` can select `coverPicture` from `packages/web/src/server/cover.ts`.
- **For builders, place it in a card:** an `img` that fills the frame with `object-fit: cover`, then `object-position: <across>% <down>%`, `transform: scale(<zoom>)` and `transform-origin: <across>% <down>%`, as in [covers.js](prototype/app/covers.js).
- **For builders, the pages:** `CoverFrame` is the frame to drag in, `placedStyle` (`lib/cover-placing.ts`) the placing rule, `CourseSketch` the card being made. The release check now also asks that the cover page sends a visitor to sign in.

### N15. The admin page's search and order

- **New:** the admin's lists can be searched by title or author, the courses that were taken off too, ordered by newest, title or author, and read 20 more at a time. Each row has the course's topic and cover.
- **Changed:** the admin page has one search box for both lists, an order beside it, and "Show more" under a list that has more. Pages of 20 are gone.
- **For builders:** `AdminFind` is the box and the order. For the rows, call `adminCourses(member, list, { search, order, steps })` from `server/admin.ts`, once for `"published"` and once for `"taken-off"`. `order` is one of `adminOrders`. `steps` is 1 at first, and one more for each "Show more". It gives `{ courses, found, total, steps }`: the first `steps` × 20 rows, how many the search has, how many the list has without it, and the step really shown. A row has `id`, `title`, `author`, `topic`, `cover`, `publishedAt` and `takenOffAt`. `newestCourses` and `takenOffCourses` are gone.

### N16. A caption under a lesson's picture

- **New:** a picture in a lesson can have a caption, one line under it for every reader. The editor asks for it below the words for people who can't see the picture, and it can be left empty.
- **Changed:** the button on a chosen picture is "Description and caption" now.
- **Changed:** in the dialog for a picture that is already there, the button says "Change description and caption".
- **Database:** nothing changes. The caption is one more value of an image block in a lesson's JSON, and a stored lesson without it stays as it is. The previous version shows such a lesson without the caption, and drops the caption when the lesson is saved there.
- **For builders:** `LessonImage` takes `caption`. `LessonEditor` needs `maxCaption`, which the site takes from `limits.caption` (500). The server makes a caption one line and cuts off what is over the limit; one that isn't text is left out.

### N2. Header, footer and signing in from a panel under the header

- **New:** "Sign in" opens a panel under the header, with the Google button and what the site keeps from Google. The reader stays on the page and is back on it after signing in. It works without JavaScript.
- **New:** the header has the search box on every page, and "/" puts the cursor in it. It has links to the catalog and, for those who have them, My courses and Admin.
- **Changed:** on a phone the header is two rows, and "Write a course" is in the account menu. A visitor is no longer offered "Write a course".
- **Changed:** the sign-in page has the indigo shape and the sky leaf of the new look. The footer is one line at the left.
- **For builders:** pages have no search box of their own for the catalog: the header's one searches it and keeps the catalog's filters. `SiteHeader` takes `search`, `mode`, `write` and `actions`. A `Menu` item can be `phoneOnly`, and `GoogleButton` can be `block`.

### N3. The catalog's cards, rows and filters

- **Changed:** a course stands on the catalog without a box: its cover with the number of lessons on it, its title, its description, its author, and its level and topic as words. A course's own cover picture shows when it has one.
- **New:** a reader chooses covers or rows. Their browser remembers it, and nothing goes to the server. A phone always gets rows; without JavaScript every screen gets covers.
- **Changed:** the topics are a row of words with the number of courses, at the top of the list and in view while it scrolls. The column of filters beside the catalog is gone. Level and order are two lists that open, made of links.
- **Changed:** a search or a filter without results says what was asked and offers the way out: clear the search, search all topics, show all courses, or write the first course of a topic.
- **For builders:** `CourseCard` is a card, and under `data-view="list"` a row (`ViewSwitch`). It takes `picture`, `seed`, `transitionName`, `match` and `topicSaid`, and `author` takes an `href`. `CourseCover` takes `picture` and `seed`, and is 9.5rem high with no corners of its own. New parts: `FilterBar`, `PickMenu`, `ViewSwitch`, `ResultsHeader`, `HiddenTitle` and `NothingFound`. `FilterLayout`, `FilterRows` and `FilterList` are gone. `Page` has the width `full`, and `Avatar` one color, the sizes up to `xl` and the tone `white`.

### N4. The front table

- **New:** on top of the whole catalog stands the newest course, with the lessons inside it and "Start reading". On a wide screen the next three stand beside it.
- **New:** when the reader's browser remembers a lesson of that course, the button says "Go on with lesson 3 of 5". When it remembers another course, a block says which one and leads back to it. This stays in the browser.
- **For builders:** the memory is `readLastLesson` and `writeLastLesson` in `lib/last-lesson.ts` of the kit; the lesson page writes it. The parts are `FrontTable`, and `ReadButton` and `ReadingBlock` in `last-read.tsx`.

### N5. The course page

- **Changed:** the cover and the facts stand at the left and stay there while the lessons scroll. Chapters and lessons stand at the right, a long course in columns on a wide screen. The page runs from side to side.
- **Changed:** the button says "Start reading", and "Go on with lesson N" when the browser remembers a lesson of the course. That lesson's row says "You stopped here".
- **New:** a course of more than 20 lessons has a box to find one by a word of its title or by its number.
- **Changed:** the topic, the level and the author's name lead to the catalog.
- **For builders:** `CourseHeader` takes `topic`, `level` and `author` as `{ name, href }`, and `picture`, which it hands to `CourseCover`. New parts: `CourseLayout`, `CourseOutline`, `StartReading`. `Page` has a width `full`. `Breadcrumb` takes `parents`, for crumbs none of which is the current page, and `oneLine`.

### N6. The lesson page

- **Changed:** the outline stands beside the text, and on a phone in a sheet behind a button under the title. On a wide screen the page runs from side to side: the outline at the left edge, the text in the middle, "Next lesson" and the lesson's headings at the right.
- **Changed:** a line shows how far the reader is. Previous and Next stand at the end. After the last lesson a box says the course is finished, with ways to the catalog, the course page and the lesson before.
- **New:** code has a "Copy" button. A long course has a box to find a lesson in the outline.
- **New:** a lesson written right to left runs that way as a whole.
- **New:** the reader's browser keeps the last lesson read, under `last-lesson`. Nothing is sent anywhere.
- **For builders:** `packages/platform-kit/src/lib/last-lesson.ts` is the one home of what the browser keeps: read it with `readLastLesson()`. `SidebarLayout` takes `sheetId` and `beside`; a `LessonHeader` with the same `outlineId` opens the sheet. `LessonNav` no longer has `finishHref`: use `CourseEnd`. `Page` has a width `column`. The lesson editor follows `lib/lesson-classes.ts`, so its text now has these spaces and headings too.

### N7. Answers to what people do, and movement between pages

- **Changed:** buttons with words have the leaf corner and are a little taller. A red button is an outline; it is filled only in the dialog that asks first. A button that is off or sending is grey instead of faded.
- **Changed:** a button that is sending says what it does, such as "Publishing", with three dots, and keeps its width.
- **Changed:** "Saved" and "Saving…" are plain grey words without an icon, and "Try again" stands right after the words it belongs to.
- **Changed:** dialogs have the leaf corner and rise as they open. Banners are tinted, red for a block.
- **Changed:** the pages for not found, an error and "only admins" have the words at the left and the logo's shapes at the right, each with a way on. A list with nothing in it has no box.
- **Changed:** following a link fades the old page into the new one, and the header and footer stand still. Not for people who turned movement off, and not with the browser's Back and Forward.
- **For builders:** give a button that sends `loading={…}` and `busyLabel="…ing"` (`NameForm` and `ConfirmDialog` take `busyLabel` too), and give `SaveState` `onRetry` instead of a button beside it. New parts: `Answer` (the line after an action) and `BackButton`.
- **For builders:** the practice sign-in page has the movement rule too, because it stands at the site's own address.
- **For builders:** to move something from one page to the next, give it the same `view-transition-name` on both, such as `course-<id>` or `outline`, only once on each page.

### N8. My courses, and a new course that starts with its outline

- **Changed:** My courses is a list of rows in the new look, and the page without any course invites its author to write one.
- **Changed:** a new course asks only for its title. It opens on its own page with the cursor in "Chapter title", and Enter goes on to the lessons. An empty lesson has a "Write" button, and opens with the cursor in its text.
- **Changed:** a course's page has the chapters and lessons at the left, "About the course" in the middle and Publish or Save changes at the right of a wide screen. Each chapter and lesson has its own buttons to rename, move and delete, in place of a menu. A chapter without lessons is deleted without asking.
- **Changed:** pressing Publish or Save changes too soon lists what is missing, and each line leads to its field. A draft needs a topic only when it is published.
- **Database:** `courses.topic_id` may be empty, and a published course must have one. Only drafts are ever without. The previous version's Publish of such a draft is refused by that rule, so after going back a version its author picks a topic by saving the course first.
- **For builders:** `POST /api/my-courses` needs only `title`. `topicId` is `null` for a course without a topic, in what is saved and what `myCourse` gives. A topic that was picked can be changed, not taken away. New parts: `MyCourseRows`, `CoverMark`, `CourseState`, `CourseSketch`, `Desk`, `ProblemList`, `DoneNote`, `Invitation`, `MovesBetweenPages`, and `FormBar beside`.
- **Changed:** every lesson in the outline has the button that opens its text: "Write" while it is empty, "Edit" after.

### N9. The lesson editor and the admin page

- **Changed:** a lesson is written the way it will be read: its title as a title, the text without a box, the toolbar above both. The course's lessons stand beside it, empty ones marked "Empty", and "Add a lesson" and "Next lesson" add one from there. On a phone the list and "What you can type" fold away, and the buttons stay at the bottom of the screen.
- **Changed:** the admin page lists courses as rows with their cover. "Unpublish" is "Take off" now, and every act is answered in a line at the top. A topic is renamed in its row.
- **Fixed:** the first click on a picture that opens a lesson chooses it. On a phone, the line being written stays above the buttons at the bottom.
- **For builders:** `WritingLayout`, `WritingOutline`, `TitleInput` and `TypingHelp` make the writing page; `LessonEditor` takes `above` for what stands between its toolbar and the text. `AdminDesk`, `CourseRows`, `TopicRows`, `Answers` with `AnswerLine` and `useAnswer`, and `Moving` make the admin page. `NameForm` takes `onCancel` and `autoFocus`.
- **Changed:** while a lesson is written, its title and text carry no ring and no mark at their side. The text cursor shows where the focus is.

### P1. Publish and unpublish

- **New:** "Publish" and "Unpublish" on the course page, and "See it as readers do" once it is published. Publishing needs a description and one lesson with something in it, and the page says what is missing.
- **New:** a course an admin took off says so and has no "Publish" until an admin allows it again.
- **For builders:** see [decision 13](decisions/013-publishing.md).

### P2. Edit a published course

- **New:** changes to a published course go live only with "Save changes". Following a link away with changes asks first, also from the header, and so does signing out.
- **New:** a change that would leave readers without a lesson or a description is refused.

### P3. My courses

- **New:** `/my-courses` lists a member's courses, the last changed first, each with its state: Draft, Published, Unpublished or "Taken off by an admin". A published one has a link to what readers see.
- **New:** at 50 courses the button "Write a course" is off, and the page says why.
- **For builders:** `ItemList` in the kit is a list of things with a name, badges, a line of facts, links and buttons.
- **For builders:** `ago(date)` in `packages/web/src/ago.ts` says how long ago something was. It reads the same in every time zone. Use it in server components only, so the browser never works it out again.
- **For builders:** `packages/web/sample-data.sql` has members who can sign in with the practice server. Rina has a course in every state.

### P4. Admin page

- **New:** `/admin`, for admins: the newest published courses with "Unpublish" (20 a page), the courses an admin took off with "Allow again", and the topics to add, rename, hide and show. Others get status 403.
- **New:** `forbidden()` from `next/navigation` shows `app/forbidden.tsx` with status 403 (`experimental.authInterrupts`). No `loading.tsx` or `<Suspense>` may be above a page that calls it, or the status is 200.
- **New:** "Allow again" publishes nothing. It lets the author publish the course again, because its text may have changed since and no admin has read that.
- **For builders:** `NameForm` in the kit is one field with its button.
- **For builders:** a page with more than one `Toaster` gives each its own `label`.

### R1. Catalog

- **New:** a catalog of all published courses, the newest first, 12 a page, with a topic filter and search. Search looks at the title, description, level, author and topic, and every word has to match.
- **New:** a course is at `/courses/12-intro-to-git`. Only the number finds it, so a link keeps working after a rename. [Decision 9](decisions/009-addresses.md)
- **Database:** adds `courses`, `chapters` and `lessons`. Nothing is removed.
- **For builders:** read courses for a public page only through `packages/web/src/server/courses.ts`. It never returns a draft or an unpublished course.
- **For builders:** make every address with `packages/web/src/address.ts`.
- **For builders:** `useTestDatabase()` from `packages/web/src/server/db/for-tests.ts` gives a quick test a real Postgres with our tables, without Docker.
- **For builders:** `bun run sample` puts "Intro to Git" and 31 made-up courses into an empty database on your PC. The site tests use the same ones. Add a course to `packages/web/sample-data.sql` when you need an odd one.

### R2. Course page

- **New:** a page for each published course: cover, topic, level, description, author, the list of lessons, and a button to start.
- **New:** a draft, an unpublished course and a course that never existed all give the same "not found" page, so nobody can tell a draft is there.
- **For builders:** the kit has `CourseHeader` for the top of a course page. The site's header and footer now line up by themselves with a page that has a list beside it, so `SiteHeader` lost its `width`.

### R3. Lesson page

- **New:** a page for each lesson, with the list of lessons beside it, and Previous, Next and Finish course.
- **New:** lessons can hold headings, lists, code, callouts, links, and bold, slanted and code words. A block the site doesn't know says so, and the rest of the lesson still shows.
- **New:** a release now also opens the newest course and its first lesson before it's called done.
- **For builders:** `packages/web/src/lesson-blocks.tsx` is the one place that shows lessons. W4 and W5 add images and videos there.

### R4. Intro to Git

- **New:** a real first course in five lessons, for someone who has never used Git. Its commands were run for real, and the output in it is what Git printed.
- **For builders:** it is in `packages/web/src/ops/intro-to-git.ts`. The command `sample` of the app image adds it to a site, once. `bun run sample` does that on your PC.

### R5. Phone layout

- **New:** the catalog, course and lesson pages work on a phone, down to a screen 320 px wide. The list of lessons is folded above the lesson, and long lines of code scroll inside their box.

### R6. The rehearsal of the server

Members notice nothing: this only tests.

- **New:** `bun run test:server` rehearses the way to a server on a virtual machine: setup (also cut off halfway), releases over SSH, visits through a pretend Cloudflare, the sign of life, a restart, a night and a restore on a second, empty server. `--plant all` proves that each step can fail.
- **For builders:** run it after a change to the server's scripts, next to `bun run test:release` and `bun run test:backup`. On Windows it stops when the disk runs low. `--keep` leaves the server to look around in.
- **Run so far:** one whole run passed, 65 results in 14 minutes. With `--plant all`, all 8 planted mistakes turned their step red.

### R6. The server

- **New:** `bun run online` makes `deploy/online.env`, the one file with every setting of the server, and says what is still missing.
- **New:** with that file, `bun run release` goes to the server over SSH; without it, as before. A release online asks for the version again (`--yes` skips that). A released version can be sent again.
- **New:** `bun run server setup|status|nightly|restore|forget-member|logs`, and `deploy/setup-server.sh`, which makes a fresh Ubuntu 24.04 ready.
- **New:** HTTPS behind Cloudflare. nginx logs no addresses and nothing behind the `?`.
- **For builders:** a server's settings are in `deploy/settings.example.env`; add a new one there and `bun run online` asks for it. A new file in `deploy/` goes to the server once it's committed. `docs/going-online.md` has the owner's steps.

### W1. Sign in with Google

- **New:** `/sign-in` with "Continue with Google". The header has "Sign in", or for a member "Write a course" and a menu with their name, "My courses", "Admin" (admins only) and "Sign out". A session lasts 30 days.
- **New:** on a PC, a practice sign-in takes Google's place, with made-up people. [Decision 10](decisions/010-practice-sign-in.md)
- **New:** every page tells the browser not to guess file types, not to pass its address on to other sites, and not to be shown inside another site.
- **New:** new settings: `SITE_ADDRESS`, `AUTH_SECRET`, `SIGN_IN_ISSUER`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ADMIN_EMAILS`. The commands add them to the settings files: [going online](going-online.md). While the Google values are empty, nobody can sign in and reading works.
- **Database:** uses `members`, `sessions`, `accounts` and `verifications`. IP addresses, browsers and Google's tokens are never stored.
- **For builders:** `currentMember()` and `memberOrSignIn(next)` from `packages/web/src/server/member.ts` say who is asking. Never read a session any other way.
- **For builders:** `safeNext()` and `signInPath()` are in `packages/web/src/address.ts`.
- **For builders:** in a browser test, `signIn(page, "Rina")` from `e2e/helpers.ts`. Also "Dimas" and "Admin Sari".
- **For builders:** only `GET /api/auth/callback/google` is open under `/api/auth`. Signing out removes what this site keeps in `sessionStorage` under keys that start with `patria:`.
- **For builders:** log an error with `whatWentWrong(error)` from `packages/web/src/server/what-went-wrong.ts`. The database puts the values of a query in its errors, such as a session's secret or an email address. What Next writes by itself goes through it too (`src/instrumentation.ts`).

### W2. Create a course

- **New:** "Write a course" opens a form for title, description, level, topic and cover. "Create course" makes a draft that only its author can see. Pressing twice makes one course. What is typed stays in the tab until the course is made. A member can have 50.
- **New:** the course's own page, where the details can be changed and the course deleted.
- **For builders:** everything an author reads or changes is in `packages/web/src/server/writing.ts`. Changes come in at `/api/my-courses`. The words these pages say are in `packages/web/src/app/my-courses/words.ts`. The kit gained `Form` (Enter sends it) and `Hold` (visible, not usable).

### W3. Chapters and lessons

- **New:** on the course page, chapters and lessons can be added, renamed, deleted and moved, also between chapters, by dragging, by keyboard or from a menu.
- **New:** a page for each lesson, with its title and text, and links to the lesson before and after.
- **New:** an empty lesson says "Empty, so readers don't see it".
- **New:** while a title is typed and not added yet, the page says so instead of "Saved", and leaving asks.

### W4. Lesson editor

- **New:** lessons are written as they will look, with a `/` menu (heading, small heading, list, numbered list, code, image, YouTube video, callout) and a toolbar with the same list for phones. Pictures can be chosen, dropped or pasted, and need a description or "Only decoration". Text pasted from Google Docs, Word or Notion keeps only the blocks a lesson has.
- **New:** lessons show pictures and YouTube videos. A video is loaded from `youtube-nocookie.com`.
- **New:** a link whose words name another site than it leads to, such as the words https://github.com leading somewhere else, is shown as plain words.
- **New:** the author is told when readers won't get a link. Readers see spaces, empty lines and line breaks as the author does. A click beside a link, video or picture dialog keeps it, and Enter in a short description makes a space.
- **New:** a lesson that was deleted meanwhile offers the way to My courses, not a reload.
- **For builders:** `LessonEditor` from `@patria/platform-kit/parts/lesson-editor`. `onChange` is called only when the lesson differs, never on opening. A lesson with something the editor doesn't know opens read-only with its own sentence, calls `onCantEdit` once and never calls `onChange`.
- **For builders:** a new block goes in `packages/web/src/lesson-json.ts`, the kit's `lib/lesson-schema.ts` and `lesson-blocks.tsx`. `lesson-editor.test.ts` fails until it has all three.
- **For builders:** `imagePath(id)` is in `packages/web/src/address.ts`.

### W5. Picture upload with limits

- **New:** members can upload a JPEG, PNG, WebP or GIF of up to 10 MB and 40 megapixels. The server makes a new WebP of it, at most 1600 px wide, without the photo's place and camera data. A moving GIF keeps moving.
- **New:** each member can keep 100 MB. A picture is public only while a published course of that member shows it.
- **New:** `ops clean-up` removes pictures that no lesson has used for 7 days (migration `0003`, `images.last_used_at`), and sign-ins that ended. The nightly backup runs it.
- **Database:** nothing new. The `images` table and `lessons.images` came with the writing tables.
- **For builders:** upload from a page with `uploadImage(file)` in `packages/web/src/upload-image.ts`. It gives `{ id, width, height }`, or `{ problem }` as a sentence to show. A picture's address is `/images/<id>`.
- **For builders:** `POST /api/images` takes the file as the raw body, only from `SITE_ADDRESS`. A `proxy.ts` in front of it would cut bodies at 10 MB: exclude this address if one is added.
- **For builders:** a header set for every path in `next.config.ts` replaces the one a route sends. `/images/<id>` needs its own `Content-Security-Policy` entry there.

### W6. Saving

- **New:** drafts and unpublished courses save by themselves. A published course saves when the author presses "Save changes". "Saved" shows only after the server said so.
- **New:** what didn't get saved is kept in the browser tab and offered when the page is opened again. Nothing of a saved page is put back by itself (the form for a new course is).
- **New:** signing out first saves a draft's last words, and asks before it throws unsaved changes away, also those left on another page and a half-filled new course.
- **For builders:** `useSaving` (`app/my-courses/use-saving.ts`) is how a page saves. See [decision 11](decisions/011-saving.md).

### The cursor stays in the title

- **For writers:** an empty lesson opens with the cursor in its text. On a slow PC or phone that could happen a moment after you had clicked the title, and what you typed then went into the text instead. The cursor now stays where you put it.

### The deploy files, sorted into folders

- **For builders:** the files of `deploy/` are in folders by job: `practice/` (only a PC), `server/` (`release.sh`, `setup-server.sh`, `status.sh`, `ops.sh` and what only a server has), `backup/` (`nightly.sh`, `restore.sh`) and `timers/` (`alive.sh` and the systemd units). Older notes name them without the folder. `deploy/README.md` says what each file is for. Nothing of the site changes.

### Planning pages moved into the docs

- **New:** the plan, the concept page and the moodboard are in `docs/planning/` and open from the docs menu.

### Wide screens and fingers

- **Changed:** My courses, a course's own page and the admin page start where the header starts, so a wide screen has no empty sides. The pages with one form, a new course and the cover, stay in the middle at a medium width.
- **Changed:** a search or filter with up to three results shows them as rows, and a few cards share the whole width.
- **Fixed:** on a course page with long chapters, a short chapter uses the width of its row, so a long chapter title is no longer squeezed into a narrow column.
- **Fixed:** on a touch screen the logo, the author under a card, a search match, and links that stand alone ("Change the cover", "See what readers see", "Back to the course") have the height a finger needs.
- **For builders:** `TextLink` takes `alone` for a link outside a sentence. `CourseGrid` takes `fill` and `rows`. `Page`'s `wide` is as wide as the header.
