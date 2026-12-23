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

- Everything from nginx on runs in Docker on one server.
- nginx is the only way in. The app, the database and the image storage have no open ports.
- Uploads and downloads go through the app, so the image storage is never open to the internet.
- nginx will only accept web traffic that comes through Cloudflare. If we ever leave Cloudflare, nginx stays.
- Cloudflare, the server and the domain come with R6. Until then everything runs locally.

## Built with

| Job | Tool | Why |
|---|---|---|
| Site | Next.js 16 with TypeScript, in one container | No separate backend to run |
| Look | Tailwind 4 and shadcn, inside the kit only | [Decision 2](decisions/002-kit-holds-all-styling.md) |
| Editor | Tiptap, unless F6 shows BlockNote is better | F6 tries both |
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

## Data

| Table | What it holds | State |
|---|---|---|
| `topics` | The topic list an admin edits | Planned, F4 |
| `courses`, `chapters`, `lessons` | What authors write | Planned, R1 to R3 |
| Members and sessions | Better Auth's own tables | Planned, W1 |
| Images | Who uploaded what, and its size. The files are in the image storage | Planned, W5 |

Rules:

- Lessons are stored as blocks (JSON) and shown by one renderer. Raw HTML is never stored or shown.
- A public page reads courses only through the shared "published courses" query, which can't return a draft.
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
| `/` | Catalog | Planned, F4 (empty) and R1 |
| `/kit` | Live preview of every part of the kit | Planned, F4 |
| `/api/health` | Says whether the app reaches its database and image storage | Planned, F4 |
| Course and lesson pages | Address format is decided in R2. A link must keep working after the course is renamed | Planned, R2 and R3 |
