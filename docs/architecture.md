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
- Uploads and downloads go through the app, so the image storage is never open to the internet. nginx refuses anything over 1 MB until W5 sets the limits.
- nginx will only accept web traffic that comes through Cloudflare. If we ever leave Cloudflare, nginx stays.
- Cloudflare, the server and the domain come with R6. Until then everything runs locally.
- The server's size is chosen in R6. With the 32 sample courses, everything together used about 290 MB of memory when idle, and 530 MB after 3,000 pages (catalog, search, topic, course and lesson) at 117 a second. The system itself and a release come on top, and weren't measured on a server.
- From R6, GitHub builds the app image (the packed-up site that Docker runs), and the server only downloads it.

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
| Stands in for the server until R6 | http://127.0.0.1:4200 | `bun run release` |
| Thrown away after a test | 4300, and 4400 to 4405 | `bun run test:site`, `bun run test:release` |

## Releases

`bun run release 0.2.0` does all of this and stops at the first problem:

1. **Check:** the automatic checks, the quick tests, the migration tests, and a click-through of the exact app image that goes out. It's built from the commit, not from the folder. This doesn't include `bun run test:release`: run that yourself after a change in `deploy/`.
2. `deploy/release.sh` takes over. It needs only bash and Docker, so a server can run it too. It asks the new version whether every setting is there, and nginx whether it can read its file.
3. **Back up** the database, and read the whole backup back. No backup, no release. Only after this may a new `compose.yml` replace the database or the image storage.
4. **Migrate** while the old version keeps running. If one migration fails, all of them are undone.
5. **Confirm** that every migration of the version is in the database.
6. **Switch**, then open the pages in `packages/web/src/ops/smoke.ts`. For about 1 second, visitors get an error.
7. **Go back** to the previous version if a page fails, with the `compose.yml` and `nginx.conf` it was released with. The database keeps its data and its new columns. Each version's two files are kept in `deploy/state/`, so a change in one of them needs a new version number.
8. Only then do the notes move to [changes.md](changes.md), and Git gets the version as a tag.

`bun run release back` starts the previous version by hand. Backups are in `deploy/backups/`, on the same machine: L3 brings nightly ones of the database and the images, outside the server.

## Data

| Table | What it holds | State |
|---|---|---|
| `topics` | The topic list an admin edits: name, position, hidden | Built. Starts with six topics |
| `courses` | What authors write: title, description, level, topic, cover, author's name, status (draft, published, unpublished) and when it was published | Built. Writing comes in W2 |
| `chapters` | A course's chapters: title and position | Built |
| `lessons` | A chapter's lessons: title, position and body | Built |
| Members and sessions | Better Auth's own tables | Planned, W1 |
| Images | Who uploaded what, and its size. The files are in the image storage | Planned, W5 |

Rules:

- Lessons are stored as blocks (JSON) and shown by one renderer. Raw HTML is never stored or shown.
- A public page reads courses only through one shared "published courses" query, which can't return a draft. It is `packages/web/src/server/courses.ts`.
- The catalog shows the newest published course first, 12 a page.
- Search looks at the title, description, level, author's name and topic. Every word has to be in one of them. Accents count.
- A card shows the course's `author_name`. When W1 links a course to a member, that member's name wins.
- On your PC, `bun run sample` puts "Intro to Git" and the made-up courses of `packages/web/sample-data.sql` into an empty database.
- A database change follows the migration rules in [decision 6](decisions/006-releases-only-add.md).

## Permissions

Checked on the server, in one place. If it isn't sure, it refuses.

| Action | Reader | Author, own course | Author, other course | Admin |
|---|---|---|---|---|
| Read a published course | Yes | Yes | Yes | Yes |
| Read a draft or unpublished course | No | Yes | No | No |
| Create a course | No | Yes | Yes | Yes |
| Edit, publish or unpublish | No | Yes | No | Unpublish only |
| Publish again after an admin unpublished it | No | No | No | Yes |
| Edit the topic list | No | No | No | Yes |

"Author" here is any signed-in member. An admin is also a member, and has an author's rights on their own courses. Admins are named in the server settings, so nobody can become one from the site.

State: reading published courses is built, and nothing else can be read. W1 brings sign-in and P1 to P4 bring the rest.

## Page addresses

| Address | Page | State |
|---|---|---|
| `/` | Catalog. `?topic=` takes a topic's number, `?q=` searches, `?page=` turns pages | Built |
| `/kit` | Live preview of every part of the kit. Search engines are told to skip it | Built |
| `/api/health` | The running version, and whether it reaches its database and image storage. Answers 503 when it doesn't | Built |
| `/courses/12-intro-to-git` | Course | Built |
| `/courses/12-intro-to-git/34-your-first-commit` | Lesson | Built |

Only the numbers find the page, so a link keeps working after a rename. [Decision 9](decisions/009-addresses.md)

## Before members can write

The tables above can stay as they are. These points get costly when they are decided late:

1. **What is in the tables of a published course is what readers see at once.** So the server refuses to save by itself on a published course (W6, P2). Edits that aren't saved yet live somewhere else.
2. **Save updates chapters and lessons, and never deletes and adds them again.** Their numbers are their addresses.
3. **"Taken off by an admin" is a new column, and it comes with the Publish button (P1), not with the admin page (P4).** Otherwise going back a version lets an author publish again what an admin took off.
4. **`created_at` and `updated_at` come before the first member writes (W2).** Added later, every older course shows the day of that release.
5. **`author_name` has to stay filled in after W1 links a course to a member.** The version before it reads only that column. A member who changes their name, or leaves, needs both changed.
6. **Take the character NUL and half an emoji out of a lesson before saving (W4).** The database refuses both, and a paste would stop the draft from saving.
7. **A link in a lesson must not pretend to be another one (before P1).** Words such as `https://github.com` can lead to another site today. Show them without the link when they are an address on another site, and refuse an address with a user name in it.
8. **P1 decides whether publishing again changes the date.** If it does, anyone can put an old course back on top of the catalog.
