# Architecture

The source of truth for how the site runs, what it stores, who may do what, and page addresses. A change that affects any of these updates this file in the same commit.

Each table below says what is **built** and what is **planned**, with the feature that brings it.

## The rule

Build against standards, not vendors. Changing the database host, the image storage or the server changes settings, not code.

## How it runs

```
Visitor -> Cloudflare -> nginx -> app (Next.js) -> Postgres
                                                -> image storage (S3-compatible)
```

- **nginx** is the program that receives every visit and passes it to the app.
- **S3-compatible** means it works like Amazon's file storage. Many hosts offer a copy of it.
- Everything from nginx on runs in Docker on one server.
- nginx is the only way in. The app, the database and the image storage have no open ports.
- The database and the image storage are on a network of their own. nginx can't reach them, and they can't reach the internet. The copy for building is looser: both have a port on the PC, for `bun run dev`.
- Uploads and downloads go through the app, so the image storage is never open to the internet. nginx refuses anything over 1 MB, except a picture, 11 MB for `/api/images`, and a file for readers to download, 21 MB for `/api/files`.
- nginx will only accept web traffic that comes through Cloudflare. If we ever leave Cloudflare, nginx stays.
- The server and the domain are R6. Its scripts are ready; until then, everything runs locally.
- On a server (`SITE_ADDRESS` starts with `https://`), `compose.server.yml` and `nginx.server.conf` in `deploy/server/` add port 443, which passes visits on to nginx.conf's port 80, and port 80, which only sends to `https://`. It lets in only visits with Cloudflare's certificate, and answers only the name in `SITE_ADDRESS`. [Decision 14](decisions/014-server.md)
- nginx logs no visitor addresses and nothing behind the `?` of an address.
- The server's size is chosen in R6. With the 32 sample courses, everything together used about 290 MB of memory when idle, and 530 MB after 3,000 pages (catalog, search, topic, course and lesson) at 117 a second. The system itself and a release come on top, and weren't measured on a server.
- The app image (the packed-up site that Docker runs) reaches the server from the PC, over SSH. The server signs in to no image store. An image that the PC doesn't have is first fetched from where GitHub keeps it. [Decision 14](decisions/014-server.md), [decision 16](decisions/016-version-then-online.md)

## Built with

| Job | Tool | Why |
|---|---|---|
| Site | Next.js 16 with TypeScript, in one container | No separate backend to run |
| Look | Tailwind 4 and shadcn, inside the kit only | [Decision 2](decisions/002-kit-holds-all-styling.md) |
| Editor | Tiptap. [Decision 7](decisions/007-editor.md) | W4 builds it |
| Database | Any Postgres, through Drizzle | [Decision 1](decisions/001-standards-not-vendors.md) |
| Image storage | Any S3-compatible storage. SeaweedFS by default | [Decision 1](decisions/001-standards-not-vendors.md) |
| Sign-in | Better Auth, Google only | [Decision 3](decisions/003-google-sign-in.md) |
| Server | Docker Compose, with nginx in front | The same setup runs on a PC |
| Tools | Bun, Vitest for logic, Playwright for real pages | |

## Folders

| Folder | What it holds | May use |
|---|---|---|
| `packages/platform-kit` | Everything visual: colors, fonts, parts | React and its own parts. Never the site, never data |
| `packages/web` | Pages, data, sign-in | The kit |

The site reads every setting through `packages/web/src/server/settings.ts`. That list is also what a release checks the server against.

On a PC there are separate copies of the whole setup, each with its own database:

| Copy | Address | Started by |
|---|---|---|
| For building | http://127.0.0.1:4100, or http://127.0.0.1:4000 with instant reload | `bun run up`, `bun run dev` |
| Stands in for the server while there is no `deploy/online.env` | http://127.0.0.1:4200 | `bun run release` |
| Thrown away after a test | 4300, and 4400 to 4405 | `bun run test:site`, `bun run test:release` |

## Versions and releases

A version is made first and put online separately. [Decision 16](decisions/016-version-then-online.md)

### Making a version

`bun run cut patch` makes the next version and puts nothing online. `patch`, `minor` and `major` count up from the newest tag, and a number such as `0.3.0` is taken as it is when it is newer. The first version is 0.1.0, whichever word you use. It stops at the first problem:

1. It refuses when there are changes that aren't committed, or no notes in `docs/next-release/`.
2. **Check:** the automatic checks, the quick tests and the migration tests. This doesn't include `bun run test:release`: run that yourself after a change in `deploy/`.
3. **Build** the app image `patria-learn:<version>` from the commit, not from the folder.
4. **Click through** that exact image.
5. Only then do the notes move to [changes.md](changes.md), in a commit of their own, and that commit gets the tag `v<version>`. That commit changes only files in `docs/`, and the image holds none, so the image is the one of the tag.

`bun run cut patch --dry-run` only says the number, the commit and the notes. The command asks nothing, so it runs on any machine with Bun, Node, Git and Docker. A tag and an entry in `changes.md` say that a version exists, not that it is online. After it, `git push --follow-tags` sends the tag along.

The Release button on GitHub (Actions, Release, Run workflow) runs the same command on `main`. For real, it keeps the image at `ghcr.io`, sends the commit and the tag to `main` and lists the version under Releases. Without "for real" it runs everything and keeps nothing. `bun run release` asks GitHub for new tags before it looks for the version, so a version made there can go online from a PC without a `git pull`.

### Putting a version online

`bun run release 0.1.0` puts a version that is made online, and `bun run release latest` the newest one. A number without a tag is refused. It tests nothing and records nothing.

The image that goes online is the one that was tested when the version was made:

- When the PC has `patria-learn:<version>`, it uses that one.
- When not, it fetches `ghcr.io/<owner>/<repository>:<version>`, where GitHub keeps the image of a version it made, and gives it that name. The owner and repository come from the address of `origin`, in small letters. A public package is handed out to anyone. A private one only to a Docker that is signed in: `docker login ghcr.io`, with a GitHub name and a token that may read packages (the scope `read:packages`). The setting `PATRIA_IMAGES` names another place, such as `127.0.0.1:5000/owner/repository`.
- When it can't be fetched, the release stops and changes nothing. `bun run release 0.1.0 --build-here` builds the image on the PC from the version's tag instead: the same source, but not the build that was tested. It is for when GitHub can't be reached, and for a version whose image GitHub doesn't have, such as one made on another PC.

Then:

1. `deploy/server/release.sh` takes over. It needs only bash and Docker, so a server can run it too. It asks the new version whether every setting is there, and nginx, through its image's start script, whether it can read its files. On a server it first checks the certificate.
2. **Back up** the database, and read the whole backup back. No backup, no release. Only after this may a new `compose.yml` replace the database or the image storage.
3. **Migrate** while the old version keeps running. If one migration fails, all of them are undone.
4. **Confirm** that every migration of the version is in the database.
5. **Switch**, then open the pages in `packages/web/src/ops/smoke.ts`. For about 1 second, visitors get an error.
6. **Go back** to the previous version if a page fails, with the setup files it went online with (`compose.yml`, `nginx.conf`, and on a server its three other files). The database keeps its data and its new columns. Each version's files are kept in `deploy/state/`, so a change in one of them needs a new version number. The certificate isn't kept per version.

`bun run release back` starts the version that was online before by hand.

**With `deploy/online.env`** the release goes to the server: it says so first and asks for the version again (`--yes` skips that). It copies the files of `deploy/` that a server needs, as the tag holds them and in the same folders, `online.env` as `server.env`, the certificates and the image over SSH, runs `server/release.sh` there, and opens `SITE_ADDRESS/api/health` from the PC. After a good release the server deletes the site's images other than this version and the one before; the nightly job deletes release dumps older than 30 days. Any version can go online again, such as after a change of settings, after going back or on a new server. `bun run server …` runs everything else there. The dumps that releases make are in `deploy/backups/`, on the same machine. Nightly ones go outside it: see Backups.

**Without it** the release stays on the PC, in the copy that stands in for the server. There the setup files are those of the folder, not of the tag.

**How the server is tested:** `bun run test:server` rehearses the way to a server, and removes everything afterwards, also after Ctrl+C. The server is a small virtual machine with Ubuntu's own server image (2 GB, 2 processors): 26.04, or 24.04 with `--ubuntu 24.04`. The setup takes both, so a change to `deploy/` is rehearsed on both. It is started by qemu in a container that gets `/dev/kvm` and no other rights, so the firewall, SSH, systemd's timers and a real restart behave as on a server. A copy of the repo plays the owner's PC and runs the real setup, release, nightly and restore scripts over SSH. That copy makes each version with `bun run cut` and puts it online with `bun run release`. A registry of its own stands in for GitHub's image store, for the releases that fetch an image. In it the checks and tests of `bun run cut` are skipped, and the app image also trusts a test certificate. A second storage, a pretend alert service and a pretend Cloudflare stand around the server. A run takes 7 to 16 minutes. On Windows it stops when the drive that holds Docker's data has less than 1.5 GB free. `--plant all` plants one mistake per step, and each step has to fail: all 9 did, on both versions of Ubuntu. Not covered: the real Cloudflare, R2, healthchecks.io, Google, Docker Hub and GitHub's image store, IPv6, and Ubuntu's updates over time.

## Backups

`deploy/backup/nightly.sh` runs every night on the server, under the same lock as a release. It sends a dump of the database (without open sign-ins) and the pictures to S3-compatible storage outside, checks that both arrived, deletes what is older than 30 days, and only then sends the sign of life. `deploy/backup/restore.sh` brings a backup back: the database in one transaction, pictures first. Both run rclone in its own container (`deploy/backup/compose.backup.yml`), so no key is on a command line. [Decision 15](decisions/015-backups.md)

| Outside | What it holds |
|---|---|
| `dumps/<time>-<version>.dump` | The database, 30 days, and always the newest 7 |
| `pictures/` | The pictures and files as the site has them now |
| `deleted/<date>/` | Pictures and files that were removed that day, 30 days |

`ops forget-member <email>` deletes a member with their courses, pictures, files, applications to become a mentor, page as a mentor, sessions and sign-ins. Without `--yes` it only shows them.

## Data

| Table | What it holds | State |
|---|---|---|
| `topics` | The topic list an admin edits: name, position, hidden | Built. Starts with six topics |
| `courses` | What authors write: title, description, level, topic (a draft may have none yet, a published course always has one), default cover, the author's own cover picture and where it sits, author's name, status (draft, published, unpublished), when it was first published, and whether an admin took it off | Built |
| `chapters` | A course's chapters: title and position | Built |
| `lessons` | A chapter's lessons: title, position and body | Built |
| `members`, `sessions`, `accounts`, `verifications` | Who signed in, and their sessions. Better Auth's own tables. No IP address, browser or Google token is stored, and an email address is never shown | Built |
| `images` | Who uploaded what, its size, and when it was last taken out of a lesson or off a cover. Lessons and covers share it. The files are in the image storage, always a WebP the server made. [Decision 12](decisions/012-images.md). A file for readers to download is a row here too, with its `kind`, stored as it was sent: the backup, the clean-up and a member's room go by this one table. [Decision 17](decisions/017-files.md) | Built |
| `members.role` | `student` or `mentor`. Starts as `student`. [Decision 18](decisions/018-roles-student-mentor-admin.md) | Built |
| `mentor_applications` | Who asked to become a mentor, what they wrote, and what an admin answered. The database lets each member have one that waits. Goes with the member | Built |
| `saved_courses` | Which courses a member saved, and when. Only they see it. A row stays while its course is unpublished, and goes with the course or the member | Built |
| `finished_lessons` | Which lessons a member marked as finished, and when. Only they see it. Goes with the lesson or the member | Built |
| `lesson_notes` | What a member wrote for themselves under a lesson, and whether they bookmarked it. Only they see it. An emptied one keeps its row, without the words, so a second tab notices. Goes with the lesson or the member | Built |
| `mentor_profiles`, `mentor_topics` | A mentor's page: headline, about, languages, time zone, topics, how long a session is, whether they are open, their usual link to the call and note for students, and whether an admin suspended it. There is a row from the first time they save it. Goes with the member | Built. No button to suspend it yet: B2 |
| `mentor_availability`, `mentor_availability_overrides` | The hours a mentor gives each week in their own time zone, and the days that differ | Planned: B3 |
| `mentorship_bookings` | Who booked whom, when, what for, its state, the link to the call and the notes. No two that hold a time of the same mentor can overlap. [Decision 19](decisions/019-mentorship-booking.md) | Planned: B4 |

Rules:

- Lessons are stored as blocks (JSON) and shown by one renderer. Raw HTML is never stored or shown.
- A cover picture is always its author's own. It is placed by `across` and `down` (0 to 100: which part shows) and `zoom` (1 to 3). A trigger in the database keeps a picture that a course shows as its cover from being removed, also by the previous version after going back.
- A public page reads courses only through one shared "published courses" query, which can't return a draft. It is `packages/web/src/server/courses.ts`.
- With nothing asked, the catalog shows the newest published course and the newest four of each topic. Any filter, search, member or order gives a list, the newest first, 12 a page. It can also sort by title or by the number of lessons.
- Search looks at the title, description, level, author's name and topic, and at the titles of the lessons that readers see. Every word has to be in one of them. Signs around a word don't count, except the ones names have, as in "C#", "C++", "100%" and ".NET". "css-grid" also finds "css" and "grid". Accents and typing mistakes do count. First come courses whose title has words that start like these, then the rest that have them on their card, then those with only a lesson about it. It reads the words of every published course for each search: about 110 ms with 5,000 courses. The filters count them in a second question, at the same time. Each course found comes with the lesson its card can name: the first lesson readers see whose title has a word that the card doesn't, and otherwise the first with any word of the search.
- A card shows the course's `author_name`, a copy of the member's name. When a member signs in with a new name, the copies change too.
- On your PC, `bun run sample` puts "Intro to Git" and the made-up courses of `packages/web/sample-data.sql` into an empty database.
- A database change follows the migration rules in [decision 6](decisions/006-releases-only-add.md).

## Permissions

Checked on the server, in one place. If it isn't sure, it refuses.

"Own" is the mentor who wrote the course, or whose page or session it is. A mentor may also do what a student may, and an admin what their own role allows. The column "Admin" says what being an admin adds. Admins are named in the server settings, so nobody can become one from the site.

State: courses are built. A public page reads only published courses, a mentor only their own (`server/writing.ts`), a member what they saved, finished and noted (`server/learning.ts`), and an admin what is published or was taken off (`server/admin.ts`). `server/permissions.ts` decides, by the role the database has at that moment, which an admin gives and takes on `/admin/mentors`. Mentorship is planned in B2 to B5.

| Courses | Visitor | Student | Mentor, own | Mentor, other | Admin |
|---|---|---|---|---|---|
| Read a published course | Yes | Yes | Yes | Yes | Yes |
| Read a draft or unpublished course | No | No | Yes | No | No |
| Create a course, upload a picture or a file | No | No | Yes | | No |
| Edit, publish, unpublish or delete | No | No | Yes | No | Unpublish only |
| Let the author publish again after an admin took it off | No | No | No | No | Yes |
| Edit the topic list | No | No | No | No | Yes |

| Roles | Visitor | Student | Mentor | Admin |
|---|---|---|---|---|
| Ask to become a mentor | No | Yes | No | No |
| Read an application | No | Own | Own | Yes |
| Approve or decline one, give or take the role | No | No | No | Yes |

| Mentorship | Visitor | Student | Mentor, own | Mentor, other | Admin |
|---|---|---|---|---|---|
| See mentors, their pages and free slots | Yes | Yes | Yes | Yes | Yes |
| Edit a mentor's page and availability | No | No | Yes | No | No |
| Suspend a mentor's page | No | No | No | No | Yes |
| Book a session | No | Yes | No | Yes | No |
| Read a booking, and get its calendar file once it is confirmed | No | The one who booked it | Yes | No | No |
| Confirm a booking | No | No | Yes, unless their page is suspended | No | No |
| Decline or complete a booking | No | No | Yes | No | No |
| Cancel a booking | No | The one who booked it | Yes | No | No |

Three rules the tables can't show:

- **A booking goes by its two people, not by their roles.** Someone who is no longer a mentor can still decline, cancel and complete what they have. Only confirming also needs the role, and a page that isn't suspended. Without them a request can only be declined or cancelled, and the student reads that the mentor can't confirm it now, not why.
- **An author keeps a say over their name.** Someone who is no longer a mentor can still unpublish and delete the courses they wrote, and nothing else.
- **What someone may not know about gives 404**, such as a stranger's booking or a suspended page. What they may know about but not do gives 403.

## Page addresses

| Address | Page | State |
|---|---|---|
| `/` | Catalog: with nothing asked, the newest course and a shelf for each topic. `?author=` keeps one member's courses, `?topic=` takes a topic's number, `?level=` is `beginner`, `intermediate` or `advanced`, `?q=` searches, `?sort=` is `title`, `short`, or `newest` for a search, `?page=` turns pages | Built |
| `/kit` | Live preview of every part of the kit. Search engines are told to skip it | Built |
| `/sign-in` | Sign in with Google. `?next=` says where to go afterwards | Built |
| `/privacy` | What the site keeps about people, and how to have it deleted. Linked from every footer | Built |
| `/robots.txt` | Allows everything, so robots can read "noindex". Names the sitemap once the site is open to search engines | Built |
| `/sitemap.xml` | The catalog, privacy, and published courses and lessons, at most 50,000 addresses. 404 while the site isn't open to search engines | Built |
| `/api/health` | The running version, and whether it reaches its database and image storage. Answers 503 when it doesn't | Built |
| `/courses/12-intro-to-git` | Course | Built |
| `/courses/12-intro-to-git/34-your-first-commit` | Lesson | Built |
| `/my-courses` | A mentor's courses, the last changed first. `?show=` keeps one state: `draft`, `published`, `unpublished` or `taken-off`. Nobody signed in goes to `/sign-in` first. A member who isn't a mentor gets status 403, or, when they once wrote something, that list with only the buttons to unpublish and delete | Built |
| `/admin` | Newest courses, the ones an admin took off, and the topic list. `?q=` searches the newest courses by title or author. A member who isn't an admin gets status 403 | Built |
| `/api/admin/…` | What the admin page sends: `courses/<id>/taken-off` (PUT takes off, DELETE lets its author publish it again), `topics` (POST adds), `topics/<id>` (PUT renames), `topics/<id>/hidden` (PUT hides, DELETE shows). Admins only, and only from this site | Built |
| `/my-courses/new` | A new course: its title is all that is asked, and nothing else is made for the author. Mentors only: another member gets status 403. Hidden from search engines, as is all of `/my-courses` | Built |
| `/my-courses/12` | A course, for its author: details, chapters and lessons, publish, delete | Built |
| `/my-courses/12/34` | A lesson, for its author | Built |
| `/my-courses/12/cover` | A course's cover, for its author: a default one, or an own picture and the part of it that shows | Built |
| `/api/images` | Takes a mentor's picture and makes a new one of it (POST). Only from the site's own pages | Built |
| `/images/<id>` | A picture, of a lesson or a cover: for everyone when a published course shows it, otherwise only for the member who uploaded it | Built |
| `/api/files?name=` | Takes a file for readers to download, checks that it is what its name says and stores it as it is (POST). Mentors only, and only from the site's own pages | Built |
| `/files/<id>?name=` | A file of a lesson, always as a download, called what `name` says: for everyone when a published course shows it, otherwise only for the member who uploaded it | Built |
| `/api/auth/callback/google` | Where Google sends people back to after signing in. Nothing else under `/api/auth` is open | Built |
| `/api/my-courses`, `…/12`, `…/12/34`, `…/12/cover`, `…/12/published` | Make, save, save the cover, delete, publish and unpublish. Only for the site's own pages | Built |
| `/become-a-mentor` | A student asks to become a mentor, and sees the answer. Members only: nobody signed in goes to `/sign-in` first. A mentor reads that they are one. Hidden from search engines | Built |
| `/api/mentor-applications` | Sends an application (POST). Students only, and only from this site. The same one twice is stored once, and another one while the first waits gets 409 | Built |
| `/admin/mentors` | Who waits for an answer, whoever asked first on top, and the members to give the role to or take it from. `?q=` searches members by name; without it only mentors are listed. A member who isn't an admin gets status 403 | Built |
| `/api/admin/mentors/…` | `applications/<id>` (PUT answers one, with a note), `<member>` (PUT makes them a mentor, DELETE a student again). Admins only, and only from this site | Built |
| `/my-learning` | The courses a member saved, with how many lessons they finished and the next one. The course they saved or read last comes first, 20 more with each `?more=`. A course that isn't published any more is left out. Members only: nobody signed in goes to `/sign-in` first. Hidden from search engines | Built |
| `/my-learning/notes` | A member's notes and bookmarks, the last one first, with a search (`?q=`), one course (`?course=`) or only bookmarks (`?only=bookmarks`), and 20 more with each `?more=`. A lesson that readers don't see is left out. Members only | Built |
| `/api/my-learning/courses/12` | Saves a published course (PUT) or removes it (DELETE). Members only, and only from this site. Any other course answers 404 | Built |
| `/api/my-learning/lessons/34/finished` | Marks a lesson of a published course as finished (PUT), which saves the course too, or takes that back (DELETE). Members only, and only from this site. Any other lesson answers 404 | Built |
| `/api/my-learning/lessons/34/note` | Saves a member's own note under a lesson of a published course (PUT), with the `revision` it started from. Members only, and only from this site. Any other lesson answers 404 | Built |
| `/api/my-learning/lessons/34/bookmarked` | Bookmarks a lesson of a published course (PUT) or takes that back (DELETE). Members only, and only from this site. Any other lesson answers 404 | Built |
| `/mentors` | The mentors who saved their page, to filter by topic, search, and keep only those who are open | Planned: B2 |
| `/mentors/<id>` | A mentor's page: about them, their courses, and booking a session. The id is the member's, as in `?author=`. 404 until they saved it, while it is suspended, and without the role | Built, booking in B4 |
| `/my-mentorship/profile` | A mentor edits their page. Only the button saves it, because everyone reads it. Nobody signed in goes to `/sign-in` first, and a member who isn't a mentor gets status 403 | Built |
| `/api/my-mentorship/profile` | Saves that page (PUT), with the `revision` it started from. Mentors only, and only from this site | Built |
| `/my-mentorship/availability`, `/api/my-mentorship/availability` | A mentor's weekly hours and the days that differ. Mentors only | Planned: B3 |
| `/api/mentors/<id>/slots?from=&to=` | A mentor's free slots, as moments in UTC. For everyone | Planned: B3 |
| `/api/mentorship/bookings` | Books a session. Members only, and only from the site's own pages | Planned: B4 |
| `/api/mentorship/bookings/<id>/calendar.ics` | A confirmed session for a calendar, and 404 for any other. Only for its two people | Planned: B4 |
| `/my-sessions` | The sessions a member booked, ahead and past | Planned: B5 |
| `/my-mentorship` | The requests and sessions a mentor has. Also for someone who was a mentor and still has some | Planned: B5 |
| `/api/mentorship/bookings/<id>/…` | Confirm, decline, cancel and complete. Only for its two people, each what they may | Planned: B5 |

Public pages give their one address (canonical) and tags for link previews, all from `SITE_ADDRESS`. A topic, a level and a page of the catalog have their own. A search or another order has the one of the same list without it. While `OPEN_TO_SEARCH` is `no`, every page says `noindex`.

`?author=` takes the member's id from `members`, such as `/?author=k3JdP0qLmZ9xVbN2sT7yWcR4hF8gA1eU`. The id is made of random letters when the member first signs in, so it says nothing about them and it stays when their name or email changes. A name can't do it: two members may share one. The id opens nothing, because permissions go by the session. A course that no member wrote, such as a sample course, has no such link. An author's name on the catalog leads there.

Only the numbers find the page, so a link keeps working after a rename. [Decision 9](decisions/009-addresses.md)

## Rules for writing

1. **What is in the tables of a published course is what readers see at once.** So the server refuses to save by itself on a published course. Edits that aren't saved yet live in the browser tab. [Decision 11](decisions/011-saving.md)
2. **Save updates chapters and lessons, and never deletes and adds them again.** Their numbers are their addresses.
3. **Every change takes its course for itself first** (`for update`), and carries the revision it started from. A page that is behind gets "changed somewhere else", never overwrites.
4. **What the browser sends is never stored as it came.** `lesson-json.ts` keeps only known blocks, and `text.ts` takes out what Postgres refuses, such as NUL and half an emoji.
5. **A link never pretends to be another one.** When its words are an address on another site, readers get the words without the link, and the author is told so.
6. **Publishing again keeps the first date.** Otherwise anyone could put an old course back on top of the catalog. [Decision 13](decisions/013-publishing.md)

