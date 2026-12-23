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
- The server's size is chosen in R6. Everything together used about 210 MB of memory when idle, and 470 MB after 3,000 catalog pages at 180 a second.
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
| `courses`, `chapters`, `lessons` | What authors write | Planned, R1 to R3 |
| Members and sessions | Better Auth's own tables | Planned, W1 |
| Images | Who uploaded what, and its size. The files are in the image storage | Planned, W5 |

Rules:

- Lessons are stored as blocks (JSON) and shown by one renderer. Raw HTML is never stored or shown.
- A public page reads courses only through one shared "published courses" query, which can't return a draft. R1 makes it, in `packages/web/src/server/courses.ts`.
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

State: planned. W1 brings sign-in and P1 to P4 bring the rest.

## Page addresses

| Address | Page | State |
|---|---|---|
| `/` | Catalog | Built, without courses. R1 adds them |
| `/kit` | Live preview of every part of the kit. Search engines are told to skip it | Built |
| `/api/health` | The running version, and whether it reaches its database and image storage. Answers 503 when it doesn't | Built |
| Course and lesson pages | R1 decides the course address, because the cards in the catalog link to it. A link must keep working after the course is renamed | Planned, R2 and R3 |

## Open until R1

Settle these at the start of R1, and write the answers in this file:

1. The address of a course.
2. The columns of `courses`, and which of them search looks in.
3. What a card shows as the author, because members only arrive with W1.
4. How a builder gets a few courses into the database on their PC. `sample-data.sql` is only for the migration test, and the real sample course is R4.
